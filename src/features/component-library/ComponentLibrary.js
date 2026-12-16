import { ComponentCard } from './ComponentCard.js';
export class ComponentLibrary {
  constructor({list,filters,search,count,components,categories,onSelect}) {
    Object.assign(this,{list,filters,search,count,components,categories,onSelect}); this.activeCategory='all'; this.selectedId=null; this.query='';
    search.addEventListener('input',()=>{this.query=search.value.trim().toLowerCase();this.renderList();});
    filters.addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(!b)return;this.activeCategory=b.dataset.category;this.renderFilters();this.renderList();});
  }
  setComponents(items){this.components=items;} setSelected(id){this.selectedId=id;this.renderList();}
  render(){this.renderFilters();this.renderList();}
  renderFilters(){this.filters.replaceChildren();this.categories.forEach(c=>{const b=document.createElement('button');b.type='button';b.className='category-chip'+(this.activeCategory===c.id?' active':'');b.dataset.category=c.id;b.textContent=c.label;this.filters.append(b);});}
  renderList(){
    const items=this.components.filter(x=>(this.activeCategory==='all'||x.category===this.activeCategory)&&(!this.query||x.name.toLowerCase().includes(this.query)||(x.description||'').toLowerCase().includes(this.query)));
    this.count.textContent=this.components.length;this.list.replaceChildren();
    if(!items.length){const empty=document.createElement('div');empty.className='empty-library';const icon=document.createElement('div');icon.className='empty-icon';icon.textContent='◇';const title=document.createElement('strong');title.textContent=this.components.length?'No hay componentes':'Tu biblioteca está vacía';const p=document.createElement('p');p.textContent=this.components.length?'Prueba otra búsqueda o categoría.':'Importa archivos STL para comenzar a construir tu catálogo.';empty.append(icon,title,p);this.list.append(empty);return;}
    items.forEach(item=>this.list.append(new ComponentCard(item,item.id===this.selectedId,()=>this.onSelect(item)).element));
  }
}