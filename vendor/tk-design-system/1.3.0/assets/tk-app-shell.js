/* TK App Shell helpers — theme controls, logos and reusable PWA installation. */
(function(root){"use strict";if(!root.document)return;
const doc=root.document;
function syncLogo(){const theme=doc.documentElement.getAttribute("data-tk-theme")||"light";doc.querySelectorAll("[data-tk-logo]").forEach(img=>{const next=theme==="dark"?img.getAttribute("data-logo-dark"):img.getAttribute("data-logo-light");if(next&&img.getAttribute("src")!==next)img.setAttribute("src",next)});}
function syncThemeButtons(){const theme=root.TKDesignSystem?root.TKDesignSystem.getTheme():(doc.documentElement.getAttribute("data-tk-theme")||"light");doc.querySelectorAll("[data-tk-theme-toggle]").forEach(button=>{button.setAttribute("aria-label",theme==="dark"?"Activar tema claro":"Activar tema oscuro");button.setAttribute("aria-pressed",String(theme==="dark"));const label=button.querySelector("[data-tk-theme-label]");if(label)label.textContent=theme==="dark"?"Tema claro":"Tema oscuro";});syncLogo();}
doc.addEventListener("click",event=>{const button=event.target.closest("[data-tk-theme-toggle]");if(button&&root.TKDesignSystem)root.TKDesignSystem.toggleTheme();});
doc.addEventListener("tk:themechange",syncThemeButtons);
if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",syncThemeButtons,{once:true});else syncThemeButtons();

let deferredInstallPrompt=null;
let installState="unavailable";
function syncInstallButtons(){doc.querySelectorAll("[data-tk-pwa-install]").forEach(button=>{const name=button.getAttribute("data-tk-app-name")||"esta aplicación";const installed=installState==="installed";button.disabled=installed;button.title=installed?"Aplicación instalada":"Instalar "+name;button.setAttribute("aria-label",button.title);button.setAttribute("aria-disabled",String(installed));button.dataset.tkInstallState=installState;});}
root.addEventListener("beforeinstallprompt",event=>{event.preventDefault();deferredInstallPrompt=event;installState="available";syncInstallButtons();});
root.addEventListener("appinstalled",()=>{deferredInstallPrompt=null;installState="installed";syncInstallButtons();root.dispatchEvent(new CustomEvent("tk:pwa-installed"));});
doc.addEventListener("click",async event=>{const button=event.target.closest("[data-tk-pwa-install]");if(!button)return;if(installState==="installed")return;const appName=button.getAttribute("data-tk-app-name")||"esta aplicación";if(!deferredInstallPrompt){root.dispatchEvent(new CustomEvent("tk:pwa-install-unavailable",{detail:{appName,button}}));return;}const promptEvent=deferredInstallPrompt;deferredInstallPrompt=null;try{await promptEvent.prompt();const choice=await promptEvent.userChoice;root.dispatchEvent(new CustomEvent("tk:pwa-install-result",{detail:{appName,outcome:choice&&choice.outcome||"unknown"}}));installState=choice&&choice.outcome==="accepted"?"installed":"unavailable";}catch(error){root.dispatchEvent(new CustomEvent("tk:pwa-install-error",{detail:{appName,error}}));installState="unavailable";}syncInstallButtons();});
if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",syncInstallButtons,{once:true});else syncInstallButtons();
})(typeof window!=="undefined"?window:globalThis);
