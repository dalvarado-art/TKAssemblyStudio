export class PropertiesPanel {
  constructor(container){this.container=container;}
  render(item){
    this.container.replaceChildren();const section=document.createElement('section');section.className='property-section';
    const icon=document.createElement('div');icon.className='property-model-icon';icon.textContent=({boards:'▣',sensors:'⌁',actuators:'⚙',connectors:'⌘',electronics:'⌬'})[item.category]||'◇';
    const title=document.createElement('h3');title.textContent=item.name;const desc=document.createElement('p');desc.className='property-description';desc.textContent=item.description||'Sin descripción disponible.';section.append(icon,title,desc);
    const details=document.createElement('div');details.className='property-details';
    const fields=[['Categoría',({boards:'Placas',sensors:'Sensores',actuators:'Actuadores',connectors:'Conectores',electronics:'Electrónica'})[item.category]||'General'],['Formato',(item.format||'STL').toUpperCase()],['Origen',item.source==='local'?'Archivo local':'Biblioteca'],['Tamaño',item.size?this.formatSize(item.size):'—']];
    fields.forEach(([label,value])=>{const row=document.createElement('div');row.className='property-row';const a=document.createElement('span');a.textContent=label;const b=document.createElement('strong');b.textContent=value;row.append(a,b);details.append(row);});this.container.append(section,details);
  }
  formatSize(n){return n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';}
}