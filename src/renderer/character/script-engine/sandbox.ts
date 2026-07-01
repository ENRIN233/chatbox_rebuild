/**
 * Builds the full HTML document for script execution inside an iframe srcdoc.
 * The user script runs in <script type="module"> inside a sandboxed iframe.
 */
export function buildSandboxHTML(scriptContent: string, scriptId: string): string {
  const code = scriptContent
    .replace(/^\s*```[\w]*\n/, '')
    .replace(/\n```\s*$/, '')
    .trim()

  // Build inline JS string (ES5-compatible for iframe srcdoc)
  const bridgeJS = [
    'var _pending=new Map(),_msgId=0',
    'function callAPI(m){var a=Array.prototype.slice.call(arguments,1);return new Promise(function(r,j){var i=++_msgId;_pending.set(i,{r:r,j:j});parent.postMessage({type:"SCRIPT_API_CALL",id:i,method:m,args:a},"*");setTimeout(function(){if(_pending.has(i)){_pending.delete(i);j(new Error("Timeout"))}},30000)})}',
    'window.addEventListener("message",function(e){if(e.data&&e.data.type==="SCRIPT_API_RESULT"){var d=_pending.get(e.data.id);if(!d)return;_pending.delete(e.data.id);if(e.data.error)d.j(new Error(e.data.error));else d.r(e.data.result)}})',
    'window.chatboxAPI={getCharacter:function(i){return callAPI("getCharacter",i)},getCurrentCharacterId:function(){return callAPI("getCurrentCharacterId")},getCurrentCharacterName:function(){return callAPI("getCurrentCharacterName")},getCharacterNames:function(){return callAPI("getCharacterNames")},createCharacter:function(d){return callAPI("createCharacter",d)},replaceCharacter:function(i,d){return callAPI("replaceCharacter",i,d)},getChatMessages:function(){return callAPI("getChatMessages")},getVariables:function(){return callAPI("getVariables")},replaceVariables:function(v){return callAPI("replaceVariables",v)},updateVariablesWith:function(v){return callAPI("updateVariablesWith",v)},getVariable:function(k){return callAPI("getVariable",k)},setVariable:function(k,v){return callAPI("setVariable",k,v)},substitudeMacros:function(t){return callAPI("substitudeMacros",t)},registerMacroLike:function(n,v){return callAPI("registerMacroLike",n,v)},generate:function(p){return callAPI("generate",p)},getPreset:function(i){return callAPI("getPreset",i)},getPresets:function(){return callAPI("getPresets")},createPreset:function(d){return callAPI("createPreset",d)},loadPreset:function(i){return callAPI("loadPreset",i)},getWorldbook:function(i){return callAPI("getWorldbook",i)},getWorldbooks:function(){return callAPI("getWorldbooks")},createWorldbook:function(d){return callAPI("createWorldbook",d)},replaceWorldbook:function(i,d){return callAPI("replaceWorldbook",i,d)},triggerSlash:function(c){return callAPI("triggerSlash",c)}}',
    'window.TavernHelper=window.chatboxAPI',
    '(function(){var o=document.getElementById("output");console.log=function(){o.textContent+=Array.from(arguments).map(function(a){return typeof a==="object"?JSON.stringify(a,null,2):String(a)}).join(" ")+"\\n"};console.error=function(){var d=document.createElement("div");d.className="script-error";d.textContent=Array.from(arguments).map(function(a){return typeof a==="object"?JSON.stringify(a,null,2):String(a)}).join(" ");o.appendChild(d)}})()',
  ].join('\n')

  return '<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<base href="' + safeBaseURL() + '">\n<style>\nbody{margin:0;padding:8px;font-family:system-ui;background:transparent;color:inherit}\n#output{white-space:pre-wrap;word-break:break-word}\n.script-error{color:#e53e3e;padding:8px;border-left:3px solid #e53e3e;background:rgba(229,62,62,.05);margin:4px 0}\n</style>\n</head>\n<body>\n<div id="output"></div>\n<script>' + bridgeJS + '</script>\n<script type="module">\n' + code + '\n</script>\n</body>\n</html>'
}

function safeBaseURL(): string {
  try { return window.location.origin }
  catch { return 'about:blank' }
}

/**
 * Creates a sandboxed iframe for script execution.
 * Only allow-scripts is set — no same-origin, no forms, no popups.
 */
export function createScriptSandbox(
  scriptContent: string,
  scriptId: string,
): HTMLIFrameElement {
  const iframe = document.createElement('iframe')
  iframe.setAttribute('sandbox', 'allow-scripts')
  iframe.style.display = 'none'
  iframe.dataset.scriptId = scriptId
  iframe.srcdoc = buildSandboxHTML(scriptContent, scriptId)
  return iframe
}