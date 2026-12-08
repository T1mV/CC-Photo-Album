
import subprocess
import sys
import time
import webbrowser
from pathlib import Path
from urllib.request import urlopen

PROJECT_DIR = Path(__file__).resolve().parent
FRONTEND_URL = "http://127.0.0.1:5500"
BACKEND_URL = "http://127.0.0.1:8000"

processes = []


def wait_for_server(url, process, timeout=60):

    start_time = time.time()

    while time.time() - start_time < timeout:

        if process.poll() is not None:
            raise RuntimeError("A server stopped unexpectedly.")

        try:
            with urlopen(url, timeout=2):
                return
        except Exception:
            time.sleep(0.5)

    raise RuntimeError(f"Server did not start in time: {url}")


try:
    print("Starting photo album application...")

    backend = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "Backend.backend:app",
            "--host",
            "127.0.0.1",
            "--port",
            "8000"
        ],
        cwd=PROJECT_DIR
    )

    processes.append(backend)

    print("Starting backend...")
    wait_for_server(BACKEND_URL, backend)

    frontend = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "http.server",
            "5500",
            "--bind",
            "127.0.0.1"
        ],
        cwd=PROJECT_DIR
    )

    processes.append(frontend)

    print("Starting frontend...")
    wait_for_server(FRONTEND_URL, frontend)
    
    print("\nPhoto album application is ready!")
    print(f"Frontend: {FRONTEND_URL}")
    print(f"Backend:  {BACKEND_URL}")
    print("\nPress CTRL+C to stop the application.")

    webbrowser.open(FRONTEND_URL)

    while True:
        for process in processes:
            if process.poll() is not None:
                raise RuntimeError("A server stopped unexpectedly.")

        time.sleep(1)

except KeyboardInterrupt:
    print("\nShutting down photo album application...")

except Exception as error:
    print(f"\nError: {error}")

finally:
    for process in processes:
        if process.poll() is None:
            process.terminate()

    for process in processes:
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()

    print("Photo album application stopped.")
