// Runs before the page is drawn, so the saved language and direction are
// right from the first moment and nothing jumps.
(function () {
  var lang = 'en';
  try { if (localStorage.getItem('parla-lang') === 'ar') lang = 'ar'; } catch (e) { /* storage is off: use English */ }
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}());
