/*
 * CYCLE OF NOW — waiting-list form.
 * States: idle → joining → done, or error (invalid email / failed request).
 */
(function () {
  'use strict';

  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /*
   * Sends the sign-up. Replace this demo with the real call once the endpoint exists:
   * a small server-side function that adds the contact to Brevo and Attio
   * (API keys must stay on the server). Resolve on success, throw on failure.
   */
  function subscribe(email) {
    return new Promise(function (resolve) { setTimeout(resolve, 700); }).then(function () {
      console.info('[waitlist] demo signup', { email: email });
    });
  }

  function init() {
    var form = document.querySelector('form.waitlist');
    var done = document.querySelector('.waitlist--done');
    if (!form || !done) return;
    var input = form.querySelector('.waitlist__input');
    var button = form.querySelector('.waitlist__button');
    var label = form.querySelector('.waitlist__label');
    var error = form.querySelector('.waitlist__error');
    var state = 'idle';

    function set(next, message) {
      state = next;
      button.disabled = next === 'joining';
      label.textContent = next === 'joining' ? 'Joining' : 'Join the waiting list';
      var isError = next === 'error';
      error.hidden = !isError;
      error.textContent = isError ? message : '';
      input.setAttribute('aria-invalid', String(isError));
      if (isError) input.setAttribute('aria-describedby', 'email-error');
      else input.removeAttribute('aria-describedby');
      if (next === 'done') { form.hidden = true; done.hidden = false; }
    }

    input.addEventListener('input', function () {
      if (state === 'error') set('idle');
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state === 'joining') return;
      var email = input.value.trim();
      if (!EMAIL.test(email)) { set('error', 'Please enter a valid email address.'); return; }
      set('joining');
      subscribe(email).then(
        function () { set('done'); },
        function () { set('error', 'Something went wrong. Please try again.'); }
      );
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
