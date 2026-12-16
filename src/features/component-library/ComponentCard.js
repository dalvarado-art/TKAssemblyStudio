export class ComponentCard {
  constructor(item,selected,onSelect){
    this.element=document.createElement('button');this.element.type='button';this.element.className='component-card'+(selected?' selected':'');this.element.setAttribute('aria-pressed',String(selected));
    const icon=document.createElement('span');icon.className='component-card-icon';icon.textContent=({boards:'▣',sensors:'⌁',actuators:'⚙',connectors:'⌘',electronics:'⌬'})[item.category]||'◇';
    const info=document.createElement('span');info.className='component-card-info';const name=document.createElement('strong');name.textContent=item.name;const meta=document.createElement('small');meta.textContent=item.source==='local'?'STL · Importado':(item.description||'Modelo STL');info.append(name,meta);
    const arrow=document.createElement('span');arrow.className='component-card-arrow';arrow.textContent='›';this.element.append(icon,info,arrow);this.element.addEventListener('click',onSelect);
  }
}