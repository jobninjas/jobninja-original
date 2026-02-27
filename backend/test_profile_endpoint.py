
import requests
import json

def test_save_profile():
    url = "http://localhost:8001/api/profile"
    email = "harshith.kavivas@gmail.com"
    
    # Mock some data similar to what the frontend sends
    data = {
        "email": email,
        "person": json.dumps({
            "firstName": "Harshith",
            "lastName": "Kavivas",
            "fullName": "Harshith Kavivas",
            "phone": "+1 (555) 123-4567",
            "email": email
        }),
        "address": json.dumps({
            "city": "Test City",
            "country": "Test Country"
        })
    }
    
    # In a real scenario, we need a token.
    # But for testing, let's see if we can trigger the endpoint.
    # The server uses Depends(get_current_user) which checks the 'token' header.
    
    # For now, let's just see if the endpoint exists and what it returns without auth.
    try:
        response = requests.post(url, data=data)
        print(f"Status: {response.status_code}")
        print(f"Response: {response.text}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_save_profile()
