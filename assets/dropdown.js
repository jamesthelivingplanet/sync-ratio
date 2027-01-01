/* Shared dropdown component (see DESIGN.md). Enhances every <select>: the native select stays in the page (hidden, same id,
   options and events) so existing code keeps working; a button and a listbox take its place. window.dropdown = {enhance(root), sync(select)}. */
(function () {
  'use strict';
  var uid = 0, open = null, proto = HTMLSelectElement.prototype;
  function el(tag, cls, attrs) {
    var n = document.createElement(tag); if (cls) n.className = cls;
    for (var k in attrs || {}) n.setAttribute(k, attrs[k]);
    return n;
  }
  function labelOf(sel) {
    if (sel.getAttribute('aria-label')) return { label: sel.getAttribute('aria-label') };
    if (sel.getAttribute('aria-labelledby')) return { by: sel.getAttribute('aria-labelledby') };
    var l = sel.id && document.querySelector('label[for="' + sel.id + '"]');
    if (l) { if (!l.id) l.id = 'dd-l' + (++uid); return { by: l.id, node: l }; }
    return {};
  }
  function enhance(root) {
    (root || document).querySelectorAll('select').forEach(function (sel) {
      if (sel.multiple || sel.size > 1 || sel._dd) return;
      build(sel);
    });
  }
  function build(sel) {
    var id = 'dd' + (++uid), lab = labelOf(sel);
    var wrap = el('span', 'dd' + (sel.style.width === 'auto' ? ' dd-auto' : ''));
    var btn = el('button', 'dd-trigger', { type: 'button', role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': id + '-list' });
    var txt = el('span', 'dd-text'); btn.appendChild(txt); btn.appendChild(el('span', 'dd-chev', { 'aria-hidden': 'true' }));
    if (lab.label) btn.setAttribute('aria-label', lab.label); else if (lab.by) btn.setAttribute('aria-labelledby', lab.by);
    sel.parentNode.insertBefore(wrap, sel); wrap.appendChild(btn); wrap.appendChild(sel);
    sel.classList.add('dd-native'); sel.setAttribute('tabindex', '-1'); sel.setAttribute('aria-hidden', 'true');
    var d = { sel: sel, wrap: wrap, btn: btn, txt: txt, id: id, list: null, hi: -1, typed: '', typedAt: 0 };
    sel._dd = d;
    btn.addEventListener('click', function () { d.list ? close(d, true) : openList(d); });
    btn.addEventListener('keydown', function (e) { key(d, e); });
    btn.addEventListener('blur', function () { setTimeout(function () { if (d.list && document.activeElement !== btn) close(d, false); }, 0); });
    if (lab.node) lab.node.addEventListener('click', function (e) { e.preventDefault(); btn.focus(); });
    new MutationObserver(function () { sync(sel); }).observe(sel, { childList: true, subtree: true, attributes: true, characterData: true });
    sync(sel);
  }
  function sync(sel) {
    var d = sel && sel._dd; if (!d) return;
    var o = sel.options[sel.selectedIndex];
    d.txt.textContent = o ? o.text : '';
    d.btn.disabled = sel.disabled;
    if (d.list) { if (sel.disabled) close(d, false); else fill(d); }
  }
  function enabled(d, i) { var o = d.sel.options[i]; return o && !o.disabled; }
  function fill(d) {
    var ul = d.list; ul.textContent = '';
    for (var i = 0; i < d.sel.options.length; i++) {
      var o = d.sel.options[i];
      var li = el('li', 'dd-opt', { role: 'option', id: d.id + '-o' + i, 'aria-selected': String(i === d.sel.selectedIndex) });
      if (o.disabled) li.setAttribute('aria-disabled', 'true');
      li.textContent = o.text; li.dataset.i = i; ul.appendChild(li);
    }
    hilite(d, d.hi, false);
  }
  function hilite(d, i, scroll) {
    d.hi = i;
    [].forEach.call(d.list.children, function (li, k) { li.classList.toggle('dd-hi', k === i); });
    if (i >= 0) { d.btn.setAttribute('aria-activedescendant', d.id + '-o' + i); var li = d.list.children[i]; if (li && scroll !== false) li.scrollIntoView({ block: 'nearest' }); }
    else d.btn.removeAttribute('aria-activedescendant');
  }
  function place(d) {
    var r = d.btn.getBoundingClientRect(), ul = d.list, vh = window.innerHeight, vw = window.innerWidth, gap = 4, edge = 8;
    ul.style.maxHeight = 'none'; ul.style.minWidth = r.width + 'px'; ul.style.width = 'max-content'; ul.style.maxWidth = (vw - 2 * edge) + 'px';
    var need = Math.min(ul.scrollHeight + 2, 360), below = vh - r.bottom - gap - edge, above = r.top - gap - edge;
    var up = need > below && above > below, h = Math.max(88, Math.min(need, up ? above : below));
    ul.style.maxHeight = h + 'px';
    ul.style.left = Math.max(edge, Math.min(r.left, vw - ul.offsetWidth - edge)) + 'px';
    ul.style.top = (up ? Math.max(edge, r.top - gap - h) : r.bottom + gap) + 'px';
  }
  function openList(d) {
    if (open && open !== d) close(open, false);
    if (d.sel.disabled) return;
    var ul = el('ul', 'dd-list', { role: 'listbox', id: d.id + '-list', tabindex: '-1' });
    var lab = d.btn.getAttribute('aria-labelledby'), al = d.btn.getAttribute('aria-label');
    if (lab) ul.setAttribute('aria-labelledby', lab); else if (al) ul.setAttribute('aria-label', al);
    d.list = ul; document.body.appendChild(ul); open = d;
    d.btn.setAttribute('aria-expanded', 'true');
    d.hi = enabled(d, d.sel.selectedIndex) ? d.sel.selectedIndex : -1; fill(d); place(d); hilite(d, d.hi);
    ul.addEventListener('mousedown', function (e) { e.preventDefault(); });
    ul.addEventListener('mousemove', function (e) { var li = e.target.closest('.dd-opt'); if (li && !li.hasAttribute('aria-disabled') && +li.dataset.i !== d.hi) hilite(d, +li.dataset.i, false); });
    ul.addEventListener('click', function (e) { var li = e.target.closest('.dd-opt'); if (li && !li.hasAttribute('aria-disabled')) choose(d, +li.dataset.i); });
  }
  function close(d, refocus) {
    if (!d.list) return;
    d.list.remove(); d.list = null; if (open === d) open = null;
    d.btn.setAttribute('aria-expanded', 'false'); d.btn.removeAttribute('aria-activedescendant');
    if (refocus) d.btn.focus();
  }
  function choose(d, i) {
    var changed = i !== d.sel.selectedIndex;
    close(d, true);
    if (!changed) return;
    d.sel.selectedIndex = i; sync(d.sel);
    d.sel.dispatchEvent(new Event('input', { bubbles: true }));
    d.sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function step(d, from, dir) {
    var n = d.sel.options.length;
    for (var i = from + dir; i >= 0 && i < n; i += dir) if (enabled(d, i)) return i;
    return from;
  }
  function edgeIdx(d, dir) { var n = d.sel.options.length, i = dir > 0 ? -1 : n; return step(d, i, dir); }
  function key(d, e) {
    var k = e.key, isOpen = !!d.list;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (k === 'Escape') { if (isOpen) { e.preventDefault(); e.stopPropagation(); close(d, true); } return; }
    if (k === 'Tab') { if (isOpen) close(d, false); return; }
    var move = null;
    if (k === 'ArrowDown') move = function () { return step(d, d.hi, 1); };
    else if (k === 'ArrowUp') move = function () { return step(d, d.hi, -1); };
    else if (k === 'Home') move = function () { return edgeIdx(d, 1); };
    else if (k === 'End') move = function () { return edgeIdx(d, -1); };
    if (move) { e.preventDefault(); if (!isOpen) { openList(d); if (k === 'ArrowDown' || k === 'ArrowUp') return; } hilite(d, move()); return; }
    if (k === 'Enter' || k === ' ') {
      e.preventDefault(); if (d.typed && k === ' ' && Date.now() - d.typedAt < 700) { type(d, k); return; }
      if (!isOpen) openList(d); else if (d.hi >= 0 && enabled(d, d.hi)) choose(d, d.hi); else close(d, true);
      return;
    }
    if (k.length === 1) { e.preventDefault(); type(d, k); }
  }
  function type(d, ch) {
    var now = Date.now(); d.typed = (now - d.typedAt > 700 ? '' : d.typed) + ch.toLowerCase(); d.typedAt = now;
    if (!d.list) openList(d);
    var n = d.sel.options.length, start = d.typed.length === 1 ? d.hi + 1 : d.hi;
    for (var j = 0; j < n; j++) {
      var i = (start + j + n) % n;
      if (enabled(d, i) && d.sel.options[i].text.trim().toLowerCase().indexOf(d.typed) === 0) { hilite(d, i); return; }
    }
  }
  document.addEventListener('mousedown', function (e) { if (open && !open.list.contains(e.target) && !open.wrap.contains(e.target)) close(open, false); }, true);
  window.addEventListener('resize', function () { if (open) place(open); });
  document.addEventListener('scroll', function (e) { if (open && !open.list.contains(e.target)) place(open); }, true);
  // Programmatic changes (select.value = ..., select.selectedIndex = ...) repaint the trigger.
  ['value', 'selectedIndex'].forEach(function (p) {
    var desc = Object.getOwnPropertyDescriptor(proto, p);
    Object.defineProperty(proto, p, { configurable: true, enumerable: desc.enumerable, get: desc.get, set: function (v) { desc.set.call(this, v); sync(this); } });
  });
  window.dropdown = { enhance: enhance, sync: sync };
  function start() {
    enhance(document);
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.tagName === 'SELECT') enhance(n.parentNode); else if (n.querySelector) enhance(n); } }); });
      if (open && !open.wrap.isConnected) close(open, false);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
