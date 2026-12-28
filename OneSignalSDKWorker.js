importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
// 알림 워커와 저장본 워커는 같은 자리(/)를 놓고 서로 밀어낸다 → 알림 워커도 저장본 일(sw.js)을 함께 맡는다. 지우면 사이트가 다시 느려진다
importScripts("sw.js");
