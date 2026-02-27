import requests

def test_ai():
    url = "http://localhost:8001/api/analyze-question"
    payload = {
        "question": "Are you authorized to work in the US?",
        "type": "input",
        "inputType": "text",
        "hostname": "test.com"
    }

    try:
        response = requests.post(url, json=payload)
        print(f"Status: {response.status_code}")
        print(f"Result: {response.json()}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_ai()
