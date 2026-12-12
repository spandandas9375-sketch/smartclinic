"""Pan-India supported cities, coordinates, and neighborhood presets for SmartClinic."""

INDIAN_CITIES = [
    {
        "name": "Bhubaneswar",
        "state": "Odisha",
        "latitude": 20.2961,
        "longitude": 85.8245,
        "areas": [
            {"label": "Saheed Nagar / Janpath", "lat": 20.2915, "lng": 85.8435},
            {"label": "Jayadev Vihar / IRC Village", "lat": 20.2980, "lng": 85.8215},
            {"label": "Capital Hospital / Unit-6", "lat": 20.2695, "lng": 85.8260},
            {"label": "Nayapalli / CRP Square", "lat": 20.2890, "lng": 85.8095},
        ],
    },
    {
        "name": "Cuttack",
        "state": "Odisha",
        "latitude": 20.4625,
        "longitude": 85.8830,
        "areas": [
            {"label": "Buxi Bazar / SCB Medical", "lat": 20.4685, "lng": 85.8890},
            {"label": "Badambadi Square", "lat": 20.4530, "lng": 85.8820},
            {"label": "CDA Sector 6", "lat": 20.4790, "lng": 85.8390},
        ],
    },
    {
        "name": "Puri",
        "state": "Odisha",
        "latitude": 19.8135,
        "longitude": 85.8312,
        "areas": [
            {"label": "Grand Road / Hospital Chhak", "lat": 19.8080, "lng": 85.8235},
            {"label": "CT Road / Marine Drive", "lat": 19.8010, "lng": 85.8410},
        ],
    },
    {
        "name": "Rourkela",
        "state": "Odisha",
        "latitude": 22.2604,
        "longitude": 84.8536,
        "areas": [
            {"label": "Civil Township", "lat": 22.2485, "lng": 84.8350},
            {"label": "Sector 19 / IGH", "lat": 22.2680, "lng": 84.8640},
        ],
    },
    {
        "name": "Bengaluru",
        "state": "Karnataka",
        "latitude": 12.9716,
        "longitude": 77.5946,
        "areas": [
            {"label": "Indiranagar 100ft Rd", "lat": 12.9784, "lng": 77.6408},
            {"label": "Koramangala 4th Block", "lat": 12.9352, "lng": 77.6245},
            {"label": "MG Road / Central", "lat": 12.9756, "lng": 77.6066},
        ],
    },
    {
        "name": "Delhi",
        "state": "Delhi NCR",
        "latitude": 28.6139,
        "longitude": 77.2090,
        "areas": [
            {"label": "Connaught Place", "lat": 28.6315, "lng": 77.2167},
            {"label": "AIIMS / South Ex", "lat": 28.5672, "lng": 77.2100},
            {"label": "Karol Bagh", "lat": 28.6519, "lng": 77.1905},
        ],
    },
    {
        "name": "Mumbai",
        "state": "Maharashtra",
        "latitude": 19.0760,
        "longitude": 72.8777,
        "areas": [
            {"label": "Bandra West", "lat": 19.0596, "lng": 72.8295},
            {"label": "Dadar Shivaji Park", "lat": 19.0213, "lng": 72.8424},
            {"label": "Powai Lake", "lat": 19.1176, "lng": 72.9060},
        ],
    },
    {
        "name": "Hyderabad",
        "state": "Telangana",
        "latitude": 17.3850,
        "longitude": 78.4867,
        "areas": [
            {"label": "Jubilee Hills", "lat": 17.4326, "lng": 78.4071},
            {"label": "Banjara Hills", "lat": 17.4156, "lng": 78.4347},
            {"label": "Madhapur / HITEC", "lat": 17.4486, "lng": 78.3908},
        ],
    },
    {
        "name": "Chennai",
        "state": "Tamil Nadu",
        "latitude": 13.0827,
        "longitude": 80.2707,
        "areas": [
            {"label": "T. Nagar", "lat": 13.0418, "lng": 80.2341},
            {"label": "Adyar", "lat": 13.0012, "lng": 80.2565},
            {"label": "Anna Nagar", "lat": 13.0850, "lng": 80.2101},
        ],
    },
    {
        "name": "Kolkata",
        "state": "West Bengal",
        "latitude": 22.5726,
        "longitude": 88.3639,
        "areas": [
            {"label": "Park Street", "lat": 22.5535, "lng": 88.3529},
            {"label": "Salt Lake Sector V", "lat": 22.5735, "lng": 88.4331},
            {"label": "Ballygunge", "lat": 22.5260, "lng": 88.3647},
        ],
    },
    {
        "name": "Pune",
        "state": "Maharashtra",
        "latitude": 18.5204,
        "longitude": 73.8567,
        "areas": [
            {"label": "FC Road / Shivajinagar", "lat": 18.5284, "lng": 73.8414},
            {"label": "Viman Nagar", "lat": 18.5679, "lng": 73.9143},
            {"label": "Baner", "lat": 18.5590, "lng": 73.7868},
        ],
    },
    {
        "name": "Ahmedabad",
        "state": "Gujarat",
        "latitude": 23.0225,
        "longitude": 72.5714,
        "areas": [
            {"label": "Navrangpura", "lat": 23.0375, "lng": 72.5610},
            {"label": "Satellite / SG Highway", "lat": 23.0258, "lng": 72.5070},
        ],
    },
    {
        "name": "Jaipur",
        "state": "Rajasthan",
        "latitude": 26.9124,
        "longitude": 75.7873,
        "areas": [
            {"label": "Malviya Nagar", "lat": 26.8549, "lng": 75.8243},
            {"label": "C-Scheme / MI Road", "lat": 26.9110, "lng": 75.7995},
        ],
    },
    {
        "name": "Lucknow",
        "state": "Uttar Pradesh",
        "latitude": 26.8467,
        "longitude": 80.9462,
        "areas": [
            {"label": "Hazratganj", "lat": 26.8495, "lng": 80.9430},
            {"label": "Gomti Nagar", "lat": 26.8560, "lng": 81.0010},
        ],
    },
    {
        "name": "Kochi",
        "state": "Kerala",
        "latitude": 9.9312,
        "longitude": 76.2673,
        "areas": [
            {"label": "Edappally / Lulu", "lat": 10.0261, "lng": 76.3125},
            {"label": "MG Road Ernakulam", "lat": 9.9740, "lng": 76.2845},
        ],
    },
    {
        "name": "Chandigarh",
        "state": "Chandigarh",
        "latitude": 30.7333,
        "longitude": 76.7794,
        "areas": [
            {"label": "Sector 17 Plaza", "lat": 30.7405, "lng": 76.7820},
            {"label": "Sector 34 / PGIMER", "lat": 30.7230, "lng": 76.7680},
        ],
    },
    {
        "name": "Patna",
        "state": "Bihar",
        "latitude": 25.5941,
        "longitude": 85.1376,
        "areas": [
            {"label": "Boring Road", "lat": 25.6150, "lng": 85.1180},
            {"label": "Kankarbagh", "lat": 25.5980, "lng": 85.1610},
        ],
    },
    {
        "name": "Guwahati",
        "state": "Assam",
        "latitude": 26.1445,
        "longitude": 91.7362,
        "areas": [
            {"label": "GS Road / Christian Basti", "lat": 26.1580, "lng": 91.7750},
            {"label": "Pan Bazar", "lat": 26.1850, "lng": 91.7430},
        ],
    },
    {
        "name": "Indore",
        "state": "Madhya Pradesh",
        "latitude": 22.7196,
        "longitude": 75.8577,
        "areas": [
            {"label": "Vijay Nagar", "lat": 22.7533, "lng": 75.8937},
            {"label": "Palasia Square", "lat": 22.7245, "lng": 75.8835},
        ],
    },
    {
        "name": "Visakhapatnam",
        "state": "Andhra Pradesh",
        "latitude": 17.6868,
        "longitude": 83.2185,
        "areas": [
            {"label": "MVP Colony", "lat": 17.7415, "lng": 83.3340},
            {"label": "Dwaraka Nagar", "lat": 17.7295, "lng": 83.3075},
        ],
    },
    {
        "name": "Ranchi",
        "state": "Jharkhand",
        "latitude": 23.3441,
        "longitude": 85.3096,
        "areas": [
            {"label": "Lalpur / Main Road", "lat": 23.3720, "lng": 85.3330},
            {"label": "Kanke Road", "lat": 23.4010, "lng": 85.3180},
        ],
    },
    {
        "name": "Nagpur",
        "state": "Maharashtra",
        "latitude": 21.1458,
        "longitude": 79.0882,
        "areas": [
            {"label": "Dharampeth", "lat": 21.1430, "lng": 79.0640},
            {"label": "Sitabuldi", "lat": 21.1435, "lng": 79.0840},
        ],
    },
    {
        "name": "Bhopal",
        "state": "Madhya Pradesh",
        "latitude": 23.2599,
        "longitude": 77.4126,
        "areas": [
            {"label": "MP Nagar Zone 1", "lat": 23.2330, "lng": 77.4340},
            {"label": "Arera Colony", "lat": 23.2140, "lng": 77.4300},
        ],
    },
]
