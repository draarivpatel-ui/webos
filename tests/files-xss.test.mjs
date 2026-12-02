import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(path.join(root, 'script.js'), 'utf8');

class FakeText {
  constructor(text) { this.textContent = String(text); this.nodeType = 3; }
}

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.listeners = {};
    this.attributes = {};
    this.style = {};
    this.className = '';
    this._text = '';
    this.innerHTMLValues = [];
    this.parentElement = null;
    this.classList = {
      add: (...names) => {
        const current = new Set(this.className.split(/\s+/).filter(Boolean));
        names.forEach((name) => current.add(name));
        this.className = [...current].join(' ');
      },
      remove: (...names) => {
        const drop = new Set(names);
        this.className = this.className.split(/\s+/).filter((name) => name && !drop.has(name)).join(' ');
      },
      toggle: (name, force) => {
        const has = this.className.split(/\s+/).includes(name);
        if (force === undefined ? !has : force) this.classList.add(name);
        else this.classList.remove(name);
      },
    };
  }
  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  addEventListener(type, fn) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(fn);
  }
  emit(type, event = {}) {
    for (const fn of this.listeners[type] || []) fn({ target: this, ...event });
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name]; }
  matches(selector) {
    if (selector === '.filerow[data-f]') return this.className.split(/\s+/).includes('filerow') && 'f' in this.dataset;
    if (selector === 'button') return this.tagName === 'BUTTON';
    if (selector.startsWith('.')) return this.className.split(/\s+/).includes(selector.slice(1));
    return this.tagName === selector.toUpperCase();
  }
  walk(out = []) {
    for (const child of this.children) {
      if (child instanceof FakeElement) {
        out.push(child);
        child.walk(out);
      }
    }
    return out;
  }
  querySelectorAll(selector) { return this.walk().filter((el) => el.matches(selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  get textContent() {
    return this._text + this.children.map((child) => child.textContent).join('');
  }
  set textContent(value) {
    this._text = String(value);
    this.children = [];
  }
  get innerHTML() { return this._text; }
  set innerHTML(value) {
    this.innerHTMLValues.push(String(value));
    this._text = String(value);
    this.children = [];
  }
}

function loadWebos(fs) {
  const storage = new Map();
  storage.set('aarivos:fs', JSON.stringify(fs));
  const ids = new Map();
  const document = {
    createElement: (tag) => new FakeElement(tag),
    createTextNode: (text) => new FakeText(text),
    querySelector(selector) {
      if (!selector.startsWith('#')) return null;
      if (!ids.has(selector.slice(1))) ids.set(selector.slice(1), new FakeElement('div'));
      return ids.get(selector.slice(1));
    },
  };
  const window = {
    addEventListener() {},
    removeEventListener() {},
    innerWidth: 1024,
    innerHeight: 768,
  };
  const localStorage = {
    getItem: (key) => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };
  const context = vm.createContext({
    document, window, localStorage,
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: () => 1,
    clearTimeout() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
  });
  vm.runInContext(`${source}\n;globalThis.__webosTest = { Apps, store };`, context, { filename: 'script.js' });
  return { context, hooks: context.__webosTest, storage };
}

const badName = '<img src=x onerror=alert(1)>.txt';
const badBody = '</pre><script>alert(1)</script>';

function loadFiles() {
  const { hooks } = loadWebos({ [badName]: badBody });
  const files = hooks.Apps.find((app) => app.id === 'files');
  const body = new FakeElement('div');
  files.render(body);
  return { body };
}

test('Files list assigns saved names through dataset and textContent', () => {
  const { body } = loadFiles();
  const rows = body.querySelectorAll('.filerow[data-f]');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].dataset.f, badName);
  assert.equal(rows[0].children[0].textContent, badName);
  assert.equal(rows[0].children[1].textContent, `${badBody.length} bytes`);
  assert.ok(!body.innerHTMLValues.some((html) => html.includes(badName)));
  assert.ok(!body.walk().some((el) => el.tagName === 'IMG' || el.tagName === 'SCRIPT'));
});

test('opening a saved file writes its path and body through textContent', () => {
  const { body } = loadFiles();
  const row = body.querySelectorAll('.filerow[data-f]')[0];
  row.emit('click');
  assert.equal(body.children[0].textContent, '/home/aariv/' + badName);
  assert.equal(body.children[1].tagName, 'PRE');
  assert.equal(body.children[1].textContent, badBody);
  assert.ok(!body.innerHTMLValues.some((html) => html.includes(badName) || html.includes(badBody)));
  assert.ok(!body.walk().some((el) => el.tagName === 'IMG' || el.tagName === 'SCRIPT'));
  body.querySelector('button').emit('click');
  assert.equal(body.querySelectorAll('.filerow[data-f]').length, 1);
});

test('Files and Terminal do not parse command or file text as HTML', () => {
  const filesStart = source.indexOf('  id: "files"');
  const filesEnd = source.indexOf('Apps.push({', filesStart);
  const filesBlock = source.slice(filesStart, filesEnd);
  assert.doesNotMatch(filesBlock, /\.innerHTML\s*=/);
  assert.match(filesBlock, /row\.dataset\.f = n/);
  assert.match(filesBlock, /nameEl\.textContent = n/);
  assert.match(filesBlock, /pre\.textContent = String\(fs\[name\]\)/);
  assert.match(filesBlock, /pathEl\.textContent = "\/home\/aariv\/" \+ name/);
  assert.doesNotMatch(source, /insertAdjacentHTML/);
  assert.match(source, /document\.createTextNode\("\\n" \+ s\)/);
});
