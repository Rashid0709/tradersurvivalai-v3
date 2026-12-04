(function(){var q=new URLSearchParams(location.search),code=q.get("auth_code")||q.get("request_token")||(q.get("s")?null:q.get("code")),sid=null,m=document.getElementById("m");
try{sid=localStorage.getItem("tsai_sid")}catch(e){}
if(!code){m.textContent="Ye page sirf broker login ke redirect ke liye hai. Dashboard par jao: /";return}
if(!sid){m.textContent="Browser session nahi mila. Dashboard khol kar dobara connect karo.";return}
fetch("/api/session",{method:"POST",headers:{"X-Sid":sid,"Content-Type":"application/json"},body:JSON.stringify({code:code})}).then(function(r){return r.json()}).then(function(j){if(j.error){m.textContent=j.error+" Dashboard par jaakar dobara try karo.";return}location.replace("/#/overview")}).catch(function(e){m.textContent="Server error: "+e.message})})();
