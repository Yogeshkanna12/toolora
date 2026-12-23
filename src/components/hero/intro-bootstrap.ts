/**
 * Runs inline, before first paint, on every full page load of the homepage, so
 * each fresh visit starts with the introduction. Nothing is remembered: links
 * inside the site do not load a new page, and so never run this. The referrer
 * covers the few that do, such as "open in a new tab". The timer is a safety
 * net: if the app's scripts fail, the page still opens.
 */
export const introBootstrapScript = `(function(){try{
var r=document.documentElement,n=performance.getEntriesByType("navigation")[0];
if(location.hash||(n&&n.type==="navigate"&&document.referrer.indexOf(location.origin+"/")===0))return;
r.dataset.intro="play";
setTimeout(function(){if(r.dataset.intro==="play")delete r.dataset.intro},12000);
}catch(e){}})();`;
