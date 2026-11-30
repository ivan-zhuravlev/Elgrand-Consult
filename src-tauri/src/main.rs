// No console window in release builds on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod links;
mod session;

fn main() {
    tauri::Builder::default()
        .manage(session::AppState::default())
        .invoke_handler(tauri::generate_handler![
            session::list_ports,
            session::connect,
            session::read_codes,
            session::start_live,
            session::stop_live_data,
            session::disconnect,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Elgrand Consult");
}
