/* GitHub Pages(정적) 모드 — localhost:8000 과 같은 화면을 PC 없이 (2026-11-16)
   화면이 서버에 묻는 /dum-* 요청을 가로채 Supabase 저장본(PC가 올린 응답)으로 대답.
   입력·저장·업로드·재계산은 PC가 켜져 있을 때만 (여기선 보기 전용). */
(function(){
  var SB_URL = "https://ythnpyogyfkrjhzmdqrp.supabase.co";
  var SB_KEY = "sb_publishable_M4NPnDxImf8IHtsh7nx75A_oMT7worW";
  var RO = "PC가 꺼져 있을 때 보는 화면이라 보기만 돼요. 입력·저장·업로드·재계산은 PC(localhost:8000)에서 해주세요.";
  var realFetch = window.fetch.bind(window);
  var CACHE = {};
  window.DUM_STATIC = true;

  function rpc(fn, body){
    return realFetch(SB_URL + "/rest/v1/rpc/" + fn, { method:"POST",
      headers:{ "apikey":SB_KEY, "Authorization":"Bearer " + SB_KEY, "Content-Type":"application/json" }, body:JSON.stringify(body) })
      .then(function(r){ return r.json(); });
  }
  function unpack(b64){
    var bin = atob(b64), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text().then(JSON.parse);
  }
  function get(token, key){
    if (CACHE[key]) return Promise.resolve(CACHE[key]);
    return rpc("dum_get", { p_token:token, p_key:key }).then(function(r){
      if (!r || !r.ok) return { __miss:true, message:(r && r.message) || "자료가 없어요" };
      return unpack(r.data).then(function(d){ CACHE[key] = d; return d; });
    });
  }
  function reply(obj, status){
    return Promise.resolve(new Response(JSON.stringify(obj), { status:status || 200, headers:{ "Content-Type":"application/json" } }));
  }
  function staff(){ var r = localStorage.getItem("dumRole"); return r === "admin" || r === "manager"; }
  function keyOf(scope, path, params){
    var ks = []; params.forEach(function(v, k){ if (k !== "token" && k !== "days" && k !== "q") ks.push([k, v]); });
    ks.sort(function(a, b){ return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    return "api|" + scope + "|" + path + "?" + ks.map(function(x){ return encodeURIComponent(x[0]) + "=" + encodeURIComponent(x[1]).replace(/%20/g, "+"); }).join("&");
  }
  function miss(d){
    if (/만료/.test(d.message || "")) return reply({ ok:false, message:"로그인이 만료되었습니다" }, 401);
    return reply({ ok:false, message:"이 화면 자료는 아직 올라와 있지 않아요 (PC에서만 볼 수 있어요)" });
  }

  function trace(path, params, token){
    var ym = params.get("ym"), kind = params.get("kind") || "dealers", code = params.get("code");
    if (params.get("mode") && params.get("mode") !== "month") return reply({ ok:false, message:"PC가 꺼져 있을 땐 '해당월'만 볼 수 있어요" });
    if (kind === "dealers") return get(token, "wf|" + ym).then(function(w){
      if (w.__miss) return miss(w);
      return reply({ ok:true, period:w.period, dealers:w.settle, generatedAt:w.generatedAt });
    });
    if (kind === "appr") return get(token, "appr|" + ym + "|__ALL__").then(function(d){ return d.__miss ? miss(d) : reply(Object.assign({ ok:true }, d)); });
    if (kind === "comp") return get(token, "comp|" + ym + "|" + code).then(function(d){ return d.__miss ? miss(d) : reply(Object.assign({ ok:true }, d)); });
    return get(token, "item|" + ym + "|" + code).then(function(d){
      if (d.__miss) return miss(d);
      var P = (params.get("pcodes") || "").split(/[\s,;\/]+/).filter(Boolean);
      var f = function(a){ return (a || []).filter(function(r){ return P.indexOf(r.pcode) >= 0; }); };
      return reply({ ok:true, code:d.code, name:d.name, period:d.period, generatedAt:d.generatedAt, pcodes:P,
                     summary:f(d.summary), forms:f(d.forms), stores:f(d.stores), sales:f(d.sales), dums:f(d.dums) });
    });
  }

  window.fetch = function(input, init){
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var m = url.match(/\/(dum-[a-z0-9-]+)(\?[^#]*)?$/);
    if (!m) return realFetch(input, init);
    var path = "/" + m[1], params = new URLSearchParams((m[2] || "").slice(1));
    var method = ((init && init.method) || "GET").toUpperCase();
    if (path === "/dum-login") {
      var b = {}; try { b = JSON.parse(init.body); } catch (e) {}
      return rpc("dum_login", { p_code:(b.id || "").trim(), p_pw:(b.pw || "").trim() }).then(function(r){
        if (!r || !r.ok) return reply({ ok:false, message:(r && r.message) || "아이디 또는 비밀번호가 올바르지 않습니다" });
        return reply({ ok:true, token:r.token, name:r.name, role:r.role });
      }).catch(function(){ return reply({ ok:false, message:"서버(슈퍼베이스)에 연결할 수 없습니다" }); });
    }
    if (method !== "GET") return reply({ ok:false, message:RO });
    var token = params.get("token") || localStorage.getItem("dumToken") || "";
    if (!token && path === "/dum-ver") return reply({ ok:true, time:null });
    if (!token) return reply({ ok:false, message:"로그인이 만료되었습니다" }, 401);
    if (path === "/dum-trace") return trace(path, params, token);
    if ((params.get("q") || "").trim()) return reply({ ok:false, message:"검색은 PC가 켜져 있을 때만 돼요" });
    if (/^\/dum-promo-(items|item-stores|settle|file)$/.test(path)) return reply({ ok:false, message:RO });
    var scope = "S";
    if (!staff()) {
      if (path === "/dum-promo") scope = localStorage.getItem("dumId") || "";
      else if (/^\/dum-(data|trend|bundle)$/.test(path)) params.set("code", localStorage.getItem("dumId") || "");
    }
    var days = (params.get("days") || "").split(",").filter(Boolean);
    return get(token, keyOf(scope, path, params)).then(function(d){
      if (d.__miss) return miss(d);
      if (path === "/dum-bundle" && days.length && d.bundle) {
        var bb = {}; days.forEach(function(x){ var k = String(parseInt(x, 10)); if (d.bundle[k]) bb[k] = d.bundle[k]; });
        return reply({ ok:true, bundle:bb });
      }
      return reply(d);
    }).catch(function(e){ return reply({ ok:false, message:"서버(슈퍼베이스)에 연결할 수 없습니다" }); });
  };

  // 파일 내려받기(정산 엑셀·취합양식·변상 엑셀)는 PC에서만
  document.addEventListener("click", function(e){
    var t = e.target && e.target.closest && e.target.closest("#pvSettle,[data-dl],#xlsx,#pvFetch,#pvRecalc");
    if (t) { e.preventDefault(); e.stopImmediatePropagation(); alert(RO); }
  }, true);

  // 화면 위 작은 표시
  document.addEventListener("DOMContentLoaded", function(){
    var b = document.createElement("div");
    b.textContent = "☁ PC 꺼짐 모드 · 보기 전용";
    b.title = RO;
    b.style.cssText = "position:fixed;right:10px;bottom:10px;z-index:99999;background:#1e3a5f;color:#fff;font:12px 'Malgun Gothic',sans-serif;padding:5px 10px;border-radius:999px;opacity:.85;pointer-events:none";
    document.body.appendChild(b);
  });
})();
