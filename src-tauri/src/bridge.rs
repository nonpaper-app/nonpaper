//! A one-time address on this computer for the website to answer the app.
//! Google signs in only on web pages it knows, so the desktop app opens the website in the browser;
//! the website then sends the browser to http://127.0.0.1:<port>/done?..., which lands here, and the
//! reply goes to the page as a "bridge-reply" event. Nothing listens once the reply has come, or after
//! ten minutes.

use std::io::{Read, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

const PAGE: &str = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Nonpaper</title>\
<style>body{font:16px/1.5 -apple-system,system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;color:#1c1b18}</style>\
</head><body><p>Fatto: torna a Nonpaper. &middot; Done: go back to Nonpaper.</p></body></html>";

#[tauri::command]
pub fn bridge_listen(app: AppHandle) -> Result<u16, String> {
  let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
  let port = listener.local_addr().map_err(|e| e.to_string())?.port();
  listener.set_nonblocking(true).map_err(|e| e.to_string())?;
  std::thread::spawn(move || {
    let deadline = Instant::now() + Duration::from_secs(600);
    while Instant::now() < deadline {
      let (mut stream, _) = match listener.accept() {
        Ok(c) => c,
        Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
          std::thread::sleep(Duration::from_millis(100));
          continue;
        }
        Err(_) => return,
      };
      let _ = stream.set_nonblocking(false);
      let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
      let mut buf = [0u8; 8192];
      let n = stream.read(&mut buf).unwrap_or(0);
      let request = String::from_utf8_lossy(&buf[..n]);
      // "GET /done?state=...&token=... HTTP/1.1"
      let path = request.lines().next().and_then(|l| l.split_whitespace().nth(1)).unwrap_or("");
      match path.strip_prefix("/done?") {
        Some(query) => {
          let _ = write!(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            PAGE.len(),
            PAGE
          );
          let _ = app.emit("bridge-reply", query.to_string());
          if let Some(w) = app.get_webview_window("main") {
            let _ = w.set_focus();
          }
          return;
        }
        // The browser may ask for a favicon first: not the reply, keep waiting.
        None => {
          let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        }
      }
    }
  });
  Ok(port)
}
