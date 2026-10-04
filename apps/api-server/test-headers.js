const http = require('http');
const url = 'http://localhost:4000/api/v1/files/local/checkins/d441f002-5868-405b-a191-54e185429f0a/checkins/bea9c7ff-2ee0-4e9a-9c6f-e94a888f1fdc/2bec0b98-4c3f-40fb-b4a8-70c6dc151b2e.jpg';
http.get(url, (res) => {
  console.log(res.headers);
});
