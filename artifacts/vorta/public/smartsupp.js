// Smartsupp live chat, loaded only when someone asks for it: there is no floating
// chat button on the page until a visitor taps a "Chat now" trigger.
(function () {
  var loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    window._smartsupp = window._smartsupp || {};
    window._smartsupp.key = 'b8eefef2db5bad94428bcb64520f3f766ebccc91';
    var o = (window.smartsupp = function () { o._.push(arguments); });
    o._ = [];
    var s = document.createElement('script');
    s.type = 'text/javascript'; s.charset = 'utf-8'; s.async = true;
    s.src = 'https://www.smartsuppchat.com/loader.js?';
    document.head.appendChild(s);
    // These need Smartsupp's Expert/Ultimate plan; lower plans ignore them and simply
    // show the chat button once the visitor has asked for it.
    window.smartsupp('theme:color', '#5f6168');
    window.smartsupp('on', 'chat:close', function () { window.smartsupp('chat:hide'); });
  }
  window.vortaOpenChat = function () {
    load();
    window.smartsupp('chat:show');
    window.smartsupp('chat:open');
  };
  // Any element with data-open-chat opens the chat too.
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest('[data-open-chat]');
    if (t) { e.preventDefault(); window.vortaOpenChat(); }
  });
})();
