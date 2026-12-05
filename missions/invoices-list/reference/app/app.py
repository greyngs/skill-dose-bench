"""WSGI application."""
from app.http import HttpError, Request, Router, json_response
from app.routes import customers, invoices


def create_app(conn):
    router = Router()
    customers.register(router)
    invoices.register(router)

    def app(environ, start_response):
        handler, params = router.match(environ["REQUEST_METHOD"], environ.get("PATH_INFO", "/"))
        if handler is None:
            return json_response(start_response, 404, {"error": "route not found"})
        try:
            status, body = handler(Request(environ, params), conn)
        except HttpError as error:
            return json_response(start_response, error.status, error.body)
        return json_response(start_response, status, body)

    return app
