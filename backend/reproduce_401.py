
import requests
import json
import hashlib
import sys

# URL to test (assuming local default port)
URL = "http://127.0.0.1:8000/api/v1/payments/auto-confirm/"

# Random token
TOKEN = "test_token_123"

def test_endpoint():
    print(f"Testing {URL} with Bearer token: {TOKEN}")
    
    headers = {
        "Authorization": f"Bearer {TOKEN}",
        "Content-Type": "application/json"
    }
    
    data = {
        "text": "Поступление 1000 RUB"
    }
    
    try:
        response = requests.post(URL, headers=headers, json=data)
        
        print(f"\nResponse Code: {response.status_code}")
        try:
            print(f"Response Body: {response.json()}")
        except:
            print(f"Response Body (text): {response.text}")
            
        if response.status_code == 401:
            print("\nFAIL: Received 401 Unauthorized. Fix did not work or server not updated.")
        elif response.status_code == 403:
             # 403 might happen if token not found (PermissionDenied/NotFound logic in view), 
             # preventing 401 means auth passthrough worked.
             # Logic says: "Реквизит с указанным токеном не найден" -> raised as NotFound (404) or PermissionDenied?
             # View raises PermissionDenied -> 403
             # View raises NotFound -> 404
             print("\nSUCCESS (Partial): 403/404 means Auth passed but token invalid (expected).")
        elif response.status_code == 404:
             print("\nSUCCESS (Partial): 404 means Auth passed (view executed).")
        elif response.status_code == 400:
             print("\nSUCCESS (Partial): 400 means Auth passed (view executed).")
        elif response.status_code == 200:
             print("\nSUCCESS: 200 OK.")
        else:
             print(f"\nUNKNOWN: {response.status_code}")

    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_endpoint()
