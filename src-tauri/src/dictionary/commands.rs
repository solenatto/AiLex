use std::fs;
use tauri::{AppHandle, Manager};

use super::ecdict;
use super::types::{UpsertDictionaryEntryArgs, WordDefinition};
use super::utils::resolve_cache_dir;

/// Query the dictionary for a word definition.
///
/// Fallback chain:
/// 1. ECDICT SQLite database (fast, offline, 760K+ entries)
/// 2. Local JSON cache (previously LLM-generated entries)
/// 3. Return NOT_FOUND error (frontend will call LLM)
#[tauri::command]
pub fn dictionary_query(word: String, cache_path: String) -> Result<WordDefinition, String> {
    let word = word.trim();
    let cache_path = cache_path.trim();

    if word.is_empty() {
        return Err("Word is required".into());
    }

    if cache_path.is_empty() {
        return Err("Dictionary cache path is not configured".into());
    }

    let cache_dir = resolve_cache_dir(cache_path)?;

    // 1. Try ECDICT SQLite first (fast offline lookup for words)
    let db_path = cache_dir.join("stardict.db");
    if ecdict::ecdict_db_exists(&db_path) {
        match ecdict::query_ecdict(&db_path, word) {
            Ok(Some(definition)) => return Ok(definition),
            Ok(None) => {
                // Not found in ECDICT, continue to JSON cache
            }
            Err(err) => {
                // SQLite error, log and continue to JSON cache
                eprintln!("ECDICT query error for '{}': {}", word, err);
            }
        }
    }

    // 2. Fallback to local JSON cache (previously LLM-generated entries)
    let file_path = cache_dir.join(format!("{}.json", word.to_lowercase()));
    if file_path.exists() {
        let content = fs::read_to_string(&file_path)
            .map_err(|err| format!("Failed to read dictionary file: {}", err))?;
        let definition: WordDefinition = serde_json::from_str(&content)
            .map_err(|err| format!("Failed to parse dictionary data: {}", err))?;
        return Ok(definition);
    }

    // 3. Nothing found
    Err(format!("Word '{}' not found in dictionary", word))
}

/// Insert or update a dictionary entry in the cache.
/// Writes to {cache_path}/{word}.json
#[tauri::command]
pub fn upsert_dictionary_entry(args: UpsertDictionaryEntryArgs) -> Result<(), String> {
    let UpsertDictionaryEntryArgs {
        cache_path,
        mut entry,
    } = args;
    let cache_path = cache_path.trim();
    if cache_path.is_empty() {
        return Err("Dictionary cache path is not configured".into());
    }

    let word = entry.word.trim().to_string();
    if word.is_empty() {
        return Err("Word is required".into());
    }

    let cache_dir = resolve_cache_dir(cache_path)?;
    fs::create_dir_all(&cache_dir)
        .map_err(|err| format!("Failed to prepare cache directory: {}", err))?;

    entry.word = word.clone();

    let payload = serde_json::to_string_pretty(&entry)
        .map_err(|err| format!("Failed to serialize dictionary entry: {}", err))?;
    let file_path = cache_dir.join(format!("{}.json", word.to_lowercase()));
    fs::write(&file_path, payload)
        .map_err(|err| format!("Failed to write dictionary entry: {}", err))?;

    Ok(())
}

/// Get the default dictionary cache path.
/// Creates the directory if it doesn't exist.
#[tauri::command]
pub fn get_default_dictionary_path(app: AppHandle) -> Result<String, String> {
    let app_dir = app.path().app_data_dir().map_err(|err| err.to_string())?;
    let dict_path = app_dir.join("dictionary");
    fs::create_dir_all(&dict_path).map_err(|err| err.to_string())?;
    Ok(dict_path.to_string_lossy().into())
}

/// Check if the dictionary is available (ECDICT SQLite or JSON cache).
/// Returns true if ECDICT db exists or at least one .json file is found.
#[tauri::command]
pub fn check_dictionary_cache_exists(cache_path: String) -> Result<bool, String> {
    let cache_path = cache_path.trim();
    if cache_path.is_empty() {
        return Ok(false);
    }

    let cache_dir = resolve_cache_dir(cache_path).map_err(|err| err.to_string())?;

    if !cache_dir.exists() || !cache_dir.is_dir() {
        return Ok(false);
    }

    // Check for ECDICT SQLite database
    let db_path = cache_dir.join("stardict.db");
    if db_path.is_file() {
        return Ok(true);
    }

    // Fallback: check for JSON cache files
    let has_json_files = fs::read_dir(&cache_dir)
        .map_err(|err| err.to_string())?
        .filter_map(|entry| entry.ok())
        .any(|entry| {
            entry
                .path()
                .extension()
                .and_then(|ext| ext.to_str())
                .map(|ext| ext.eq_ignore_ascii_case("json"))
                .unwrap_or(false)
        });

    Ok(has_json_files)
}

/// Return up to 8 word suggestions for a given prefix.
/// Requires the ECDICT SQLite database. Returns an empty list when the
/// database is missing, the prefix is too short, or any error occurs.
#[tauri::command]
pub fn dictionary_suggest(prefix: String, cache_path: String) -> Result<Vec<String>, String> {
    let prefix = prefix.trim();
    let cache_path = cache_path.trim();

    if prefix.len() < 2 || cache_path.is_empty() {
        return Ok(vec![]);
    }

    let cache_dir = resolve_cache_dir(cache_path)?;
    let db_path = cache_dir.join("stardict.db");

    if !ecdict::ecdict_db_exists(&db_path) {
        return Ok(vec![]);
    }

    ecdict::suggest_ecdict(&db_path, prefix, 8)
        .map_err(|e| format!("Suggestion query failed: {}", e))
}

/// Count the number of dictionary entries.
///
/// Priority:
/// 1. If ECDICT SQLite database exists, return the row count from the stardict table.
/// 2. Otherwise, count `.json` files in the cache directory.
#[tauri::command]
pub fn count_dictionary_entries(cache_path: String) -> Result<u64, String> {
    let cache_path = cache_path.trim();
    if cache_path.is_empty() {
        return Ok(0);
    }

    let cache_dir = resolve_cache_dir(cache_path).map_err(|err| err.to_string())?;

    if !cache_dir.exists() || !cache_dir.is_dir() {
        return Ok(0);
    }

    // 1. Try ECDICT SQLite first
    let db_path = cache_dir.join("stardict.db");
    if db_path.is_file() {
        match rusqlite::Connection::open(&db_path) {
            Ok(conn) => {
                match conn.query_row("SELECT COUNT(*) FROM stardict", [], |row| {
                    let count: i64 = row.get(0)?;
                    Ok(count as u64)
                }) {
                    Ok(count) => return Ok(count),
                    Err(err) => {
                        eprintln!("Failed to count ECDICT entries: {}", err);
                    }
                }
            }
            Err(err) => {
                eprintln!("Failed to open ECDICT db for counting: {}", err);
            }
        }
    }

    // 2. Fallback: count JSON files
    let mut count: u64 = 0;

    let entries = fs::read_dir(&cache_dir).map_err(|err| err.to_string())?;
    for entry in entries {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };

        let path = entry.path();
        if path.is_file() {
            if let Some(ext) = path.extension().and_then(|ext| ext.to_str()) {
                if ext.eq_ignore_ascii_case("json") {
                    count += 1;
                }
            }
        }
    }

    Ok(count)
}
