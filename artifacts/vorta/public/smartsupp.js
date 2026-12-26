// Smartsupp live chat
var _smartsupp = _smartsupp || {};
_smartsupp.key = 'b8eefef2db5bad94428bcb64520f3f766ebccc91';
window.smartsupp||(function(d) {
  var s,c,o=smartsupp=function(){ o._.push(arguments)};o._=[];
  s=d.getElementsByTagName('script')[0];c=d.createElement('script');
  c.type='text/javascript';c.charset='utf-8';c.async=true;
  c.src='https://www.smartsuppchat.com/loader.js?';s.parentNode.insertBefore(c,s);
})(document);
// Grey chat button, to match the site.
smartsupp('theme:color', '#5f6168');
