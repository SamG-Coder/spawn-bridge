/**
 * What browsers give elements before any style sheet speaks. `:where()` lets everything the game says win over it.
 */
export const defaults = `
:where(html, body, div, p, h1, h2, h3, h4, h5, h6, ul, ol, dl, dt, dd, li, section, article, aside, main, nav, header,
  footer, figure, figcaption, form, fieldset, legend, blockquote, address, pre, hr, details, summary) {
  display: block;
}
:where(head, link, meta, title, style, script, template, audio, noscript, [hidden]) { display: none; }
:where(body) { margin: 8px; }
:where(p, dl) { margin: 1em 0; }
:where(h1) { margin: 0.67em 0; font-size: 2em; font-weight: 700; }
:where(h2) { margin: 0.83em 0; font-size: 1.5em; font-weight: 700; }
:where(h3) { margin: 1em 0; font-size: 1.17em; font-weight: 700; }
:where(h4) { margin: 1.33em 0; font-weight: 700; }
:where(h5) { margin: 1.67em 0; font-size: 0.83em; font-weight: 700; }
:where(ul, ol) { margin: 1em 0; padding-left: 40px; }
:where(b, strong, th) { font-weight: bolder; }
:where(i, em) { font-style: italic; }
:where(u) { text-decoration: underline; }
:where(small) { font-size: 0.83em; }
:where(kbd, code, samp, pre) { font-family: monospace; }
:where(pre) { margin: 1em 0; white-space: pre; }
:where(hr) { margin: 0.5em 0; height: 1px; background: #808080; }
:where(button, input, textarea) {
  display: inline-block; letter-spacing: 0; font: 400 13.3333px Arial, sans-serif; color: #000000; cursor: default;
}
:where(button) {
  box-sizing: border-box; padding: 1px 6px; border: 1px solid #767676; border-radius: 3px; background: #efefef;
  text-align: center; align-content: center;
}
:where(button:disabled, input:disabled) { border-color: #c0c0c0; color: #a0a0a0; }
:where(input, textarea) {
  padding: 1px 2px; width: 173px; min-height: 16px; line-height: normal; border: 1px solid #767676;
  background: #ffffff; cursor: text;
}
:where(textarea) { height: 36px; }
:where(input[type="range"]) {
  margin: 2px; padding: 0; width: 129px; height: 16px; border: none; background: none; cursor: default;
}
:where(input[type="range"])::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: #c4c4c4; }
:where(input[type="range"])::-webkit-slider-thumb {
  width: 16px; height: 16px; border-radius: 8px; background: #0075ff;
}
:where(input[type="checkbox"]) {
  box-sizing: border-box; margin: 3px 3px 3px 4px; padding: 0; width: 13px; height: 13px; min-height: 0;
  border-radius: 2px; color: #ffffff; cursor: default;
}
:where(input[type="checkbox"]:checked) { border-color: #0075ff; background: #0075ff; }
:where(svg) { overflow: hidden; }
`;
