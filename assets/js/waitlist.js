/*
 * CYCLE OF NOW — waiting-list form.
 * States: idle → joining → done, or error (invalid email / failed request).
 */
(function () {
  'use strict';

  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /*
   * Sends the sign-up to api/subscribe.php, which passes it to Attio (and Brevo once set up).
   * Resolves on success, rejects on failure.
   */
  function subscribe(email, honeypot) {
    return fetch('/api/subscribe.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ email: email, website: honeypot })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok || !body.ok) throw new Error(body.error || 'HTTP ' + res.status);
      });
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
      var trap = form.querySelector('input[name="website"]');
      subscribe(email, trap ? trap.value : '').then(
        function () { set('done'); },
        function () { set('error', 'Something went wrong. Please try again.'); }
      );
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
