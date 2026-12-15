// Small embedded control: ready handshake and safe text output only.
(function () {
  'use strict';
  var host = document.getElementById('controlAddIn') || document.body;
  host.textContent = '';
  var shell = document.createElement('div');
  shell.className = 'ala-shell';
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) shell.setAttribute('data-theme', 'dark');
  var content = shell.appendChild(document.createElement('div'));
  content.className = 'ala-status';
  host.appendChild(shell);
  window.SetText = function (value) { content.textContent = String(value); };
  var nav = window.Microsoft && window.Microsoft.Dynamics && window.Microsoft.Dynamics.NAV;
  if (nav) nav.InvokeExtensibilityMethod('ControlReady', []);
}());
