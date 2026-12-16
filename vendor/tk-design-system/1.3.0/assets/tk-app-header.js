/* TK App Header v1.3 — config-driven renderer. Apps provide data; TKDS owns markup and presentation. */
(function(root){"use strict";if(!root.document)return;const doc=root.document;
const defaults={logoLight:"",logoDark:"",title:"",subtitle:"",status:"",navigation:[],actions:[],user:"",showThemeToggle:true,logoutLabel:"Salir"};
function el(tag,className,text){const node=doc.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=String(text);return node;}
function emit(host,id,source){host.dispatchEvent(new CustomEvent("tk:app-action",{bubbles:true,detail:{id,source}}));}
function render(host){if(host.dataset.tkHeaderReady==="true")return;let config;try{config=Object.assign({},defaults,JSON.parse(host.getAttribute("data-tk-app-header")||"{}"));}catch(error){host.dispatchEvent(new CustomEvent("tk:app-header-error",{detail:{error}}));return;}
const header=el("header","tk-app-header-frame");header.setAttribute("data-tk-app-header-root","");
const brand=el("div","tk-app-header-frame__brand");
if(config.logoLight||config.logoDark){const logo=el("img","tk-app-header-frame__logo");logo.alt="Tecnikids";logo.setAttribute("data-tk-logo","");if(config.logoLight)logo.setAttribute("data-logo-light",config.logoLight);if(config.logoDark)logo.setAttribute("data-logo-dark",config.logoDark);logo.src=(doc.documentElement.getAttribute("data-tk-theme")==="dark"?config.logoDark:config.logoLight)||config.logoLight||config.logoDark;brand.append(logo);}
brand.append(el("span","tk-app-header-frame__divider"));const product=el("div","tk-app-header-frame__product");product.append(el("h1","tk-app-header-frame__title",config.title));if(config.subtitle)product.append(el("p","tk-app-header-frame__subtitle",config.subtitle));if(config.status)product.append(el("p","tk-app-header-frame__status",config.status));brand.append(product);header.append(brand);
const nav=el("nav","tk-app-header-frame__nav");nav.setAttribute("aria-label",config.navigationLabel||"Navegación principal");(config.navigation||[]).forEach(item=>{const a=el("a","",item.label);a.href=item.href||"#";if(item.active){a.setAttribute("aria-current","page");}if(item.id)a.dataset.tkNavId=item.id;nav.append(a);});if(nav.childElementCount)header.append(nav);
header.append(el("span","tk-app-header-frame__spacer"));
const actions=el("div","tk-app-header-frame__actions");(config.actions||[]).forEach(item=>{const b=el("button","tk-app-header-frame__action",item.label);b.type="button";if(item.variant==="danger")b.classList.add("tk-app-header-frame__logout");b.dataset.tkAction=item.id||"";b.addEventListener("click",()=>emit(host,item.id||"", "action"));actions.append(b);});
if(config.showThemeToggle){const theme=el("button","tk-app-header-frame__action tk-app-header-frame__theme","☼");theme.type="button";theme.setAttribute("data-tk-theme-toggle","");theme.setAttribute("aria-label","Cambiar tema");actions.append(theme);}
if(config.user)actions.append(el("span","tk-app-header-frame__user",config.user));
if(config.logout!==false){const logout=el("button","tk-app-header-frame__logout",config.logoutLabel||"Salir");logout.type="button";logout.addEventListener("click",()=>emit(host,config.logoutAction||"logout","logout"));actions.append(logout);}
header.append(actions);host.replaceChildren(header);host.dataset.tkHeaderReady="true";
}
function init(){doc.querySelectorAll("[data-tk-app-header]").forEach(render);}
if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",init,{once:true});else init();
root.TKDesignSystem=root.TKDesignSystem||{};root.TKDesignSystem.AppHeader={mount:render,refresh:init,version:"1.3.0"};
})(typeof window!=="undefined"?window:globalThis);
