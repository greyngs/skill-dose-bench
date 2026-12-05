class ListSource:
    def __init__(self, orders):
        self.orders = orders

    def fetch_orders(self):
        return iter(self.orders)


class MemorySink:
    def __init__(self):
        self.batches = []

    def write_batch(self, table, rows):
        self.batches.append((table, rows))
