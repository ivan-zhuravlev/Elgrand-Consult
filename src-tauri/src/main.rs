// No console window in release builds on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod applog;
mod files;
mod links;
mod session;

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(session::AppState::default())
        .setup(|app| {
            if let (Ok(docs), Ok(data)) = (files::app_dir(app.handle(), ""), app.path().app_data_dir()) {
                files::migrate_names(&docs, &data);
                applog::init(docs, data);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            session::list_ports,
            session::connect,
            session::read_codes,
            session::start_live,
            session::stop_live_data,
            session::disconnect,
            session::add_mark,
            session::save_check,
            files::list_checks,
            files::list_recordings,
            files::load_recording,
            files::rename_recording,
            files::export_csv,
            files::open_folder,
            session::clear_codes,
            applog::app_log,
            applog::set_log_lang,
            applog::read_app_log,
            files::save_log_table,
            files::delete_recording,
            session::find_units,
            files::trim_recording,
            files::export_bundle,
            files::get_meta,
            files::set_meta,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Elgrand Consult");
}
