"""Small read-only load check for a local workspace that already contains runs."""
import argparse
import concurrent.futures
import http.client
import json
import math
import time


def measure(port):
    start = time.perf_counter()
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    try:
        connection.request("GET", "/api/v1/runs")
        response = connection.getresponse()
        data = json.loads(response.read())
        if response.status != 200 or not data or not all(row.get("id") for row in data):
            raise RuntimeError("A local development workspace containing at least one run is required")
        return 1000 * (time.perf_counter() - start)
    finally:
        connection.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=8080)
    args = parser.parse_args()
    for _ in range(5):
        measure(args.port)
    with concurrent.futures.ThreadPoolExecutor(max_workers=20) as pool:
        latencies = sorted(pool.map(measure, [args.port] * 100))
    p95 = latencies[math.ceil(len(latencies)*.95)-1]
    print(f"100 GET /runs requests with 20 clients, p95 {p95:.1f} ms")
    if p95 >= 300:
        raise SystemExit("Above the PRD target of 300 ms")
