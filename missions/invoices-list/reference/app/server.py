from wsgiref.simple_server import make_server

from app.app import create_app
from app.db import connect, seed

if __name__ == "__main__":
    conn = connect()
    seed(conn)
    make_server("", 8000, create_app(conn)).serve_forever()
