import { cloneElement, isValidElement, useEffect, useRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { X, Loader2, Check, AlertCircle, Info, ChevronDown, Search, ArrowUpRight } from 'lucide-react';
import { cn, initials } from '../lib/utils';

export function Button({children,variant='primary',className='',loading=false,type='button',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{variant?:'primary'|'secondary'|'ghost'|'danger';loading?:boolean}) { return <button type={type} className={cn('btn',`btn-${variant}`,className)} {...props} disabled={loading||props.disabled} aria-busy={loading||props['aria-busy']}>{loading&&<Loader2 size={16} className="animate-spin" aria-hidden="true"/>}{children}</button>; }
export function IconButton({children,className='',type='button',...props}:ButtonHTMLAttributes<HTMLButtonElement>) { return <button type={type} className={cn('icon-button',className)} {...props}>{children}</button>; }
export function Badge({children,color,className=''}:{children:ReactNode;color?:string;className?:string}) { const s=String(children).toLowerCase();const c=color||(s.includes('active')||s.includes('paid')||s.includes('resolved')||s.includes('approved')||s.includes('confirmed')||s.includes('good')||s.includes('present')||s.includes('verified')||s.includes('completed')?'green':s.includes('pending')||s.includes('reserved')||s.includes('expir')||s.includes('notice')||s.includes('scheduled')||s.includes('progress')?'amber':s.includes('overdue')||s.includes('blocked')||s.includes('repair')||s.includes('cancel')?'red':s.includes('new')||s.includes('enquiry')?'purple':'gray'); return <span className={cn('badge',`badge-${c}`,className)}><span className="badge-dot"/>{children}</span>; }
export function Avatar({name,size='md',color='purple'}:{name:string;size?:'sm'|'md'|'lg';color?:string}) { return <span className={cn('avatar',`avatar-${size}`,`avatar-${color}`)}>{initials(name)}</span>; }

const modalStack: HTMLDivElement[] = [];
let originalOverflow = '';
const focusable = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')).filter(node => !node.closest('[hidden], [inert]') && node.getAttribute('aria-hidden') !== 'true' && node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden');

export function Modal({title,description,children,onClose,wide=false,className,id}:{title:string;description?:string;children:ReactNode;onClose:()=>void;wide?:boolean;className?:string;id?:string}) {
  const ref=useRef<HTMLDivElement>(null); const closeRef=useRef(onClose); closeRef.current=onClose;
  useEffect(()=>{
    const node=ref.current; if(!node) return;
    const previous=document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if(!modalStack.length) { originalOverflow=document.body.style.overflow; document.body.style.overflow='hidden'; }
    modalStack.push(node);
    const key=(event:KeyboardEvent)=>{
      if(modalStack[modalStack.length-1]!==node) return;
      if(event.key==='Escape') { event.preventDefault(); event.stopPropagation(); closeRef.current(); }
      if(event.key==='Tab') {
        const elements=focusable(node); const first=elements[0], last=elements[elements.length-1];
        if(!first) { event.preventDefault(); node.focus(); return; }
        if(!node.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey?last:first).focus(); }
        else if(event.shiftKey&&document.activeElement===first) { event.preventDefault(); last.focus(); }
        else if(!event.shiftKey&&document.activeElement===last) { event.preventDefault(); first.focus(); }
      }
    };
    const focusIn=(event:FocusEvent)=>{
      if(modalStack[modalStack.length-1]===node && event.target instanceof Node && !node.contains(event.target)) (focusable(node)[0] || node).focus();
    };
    document.addEventListener('keydown',key); document.addEventListener('focusin',focusIn);
    const field=focusable(node).find(element=>element.matches('input:not([type="file"]):not([type="checkbox"]):not([type="radio"]),select,textarea'));
    (field || focusable(node)[0] || node).focus();
    return ()=>{
      document.removeEventListener('keydown',key); document.removeEventListener('focusin',focusIn);
      const index=modalStack.indexOf(node); if(index>=0) modalStack.splice(index,1);
      if(!modalStack.length) document.body.style.overflow=originalOverflow;
      if(previous?.isConnected && previous!==document.body && !previous.closest('[hidden], [inert]') && previous.getClientRects().length) {
        const top=modalStack[modalStack.length-1]; if(!top || top.contains(previous)) previous.focus();
      } else if(modalStack.length) { const top=modalStack[modalStack.length-1]; (focusable(top)[0] || top).focus(); }
    };
  },[]);
  return <div className="modal-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} id={id} className={cn('modal',wide&&'modal-wide',className)}><div className="modal-header"><div><h2>{title}</h2>{description&&<p>{description}</p>}</div><IconButton onClick={onClose} aria-label="Close" title="Close dialog"><X size={20}/></IconButton></div>{children}</div></div>;
}
export function Field({label,children,required=false,hint}:{label:string;children:ReactNode;required?:boolean;hint?:string}) {
  let assigned=false;
  const labelControl=(node:ReactNode):ReactNode=>{
    if(Array.isArray(node)) return node.map(labelControl);
    if(!isValidElement(node)) return node;
    const props=node.props as {children?:ReactNode; 'aria-label'?:string; 'aria-labelledby'?:string};
    const control=node.type==='input'||node.type==='select'||node.type==='textarea'||node.type===Input||node.type===Select;
    if(control&&!assigned){assigned=true;return props['aria-label']||props['aria-labelledby']?node:cloneElement(node as React.ReactElement<any>,{'aria-label':label});}
    if(props.children) return cloneElement(node as React.ReactElement<any>,{},labelControl(props.children));
    return node;
  };
  return <label className="field"><span>{label}{required&&<i> *</i>}</span>{labelControl(children)}{hint&&<small>{hint}</small>}</label>;
}
export function Input({className='',...props}:React.InputHTMLAttributes<HTMLInputElement>) { return <input className={cn('input',className)} {...props}/>; }
export function Select({children,className='',...props}:React.SelectHTMLAttributes<HTMLSelectElement>) { return <div className="select-wrap"><select className={cn('input',className)} {...props}>{children}</select><ChevronDown size={16}/></div>; }
export function SearchInput({value,onChange,placeholder='Search...',className=''}:{value:string;onChange:(v:string)=>void;placeholder?:string;className?:string}) { return <div className={cn('search-input',className)}><Search size={17}/><input aria-label={placeholder} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/>{value&&<button type="button" onClick={()=>onChange('')} aria-label="Clear search"><X size={14}/></button>}</div>; }
export function Empty({icon, title='Nothing here yet',description='Get started by adding your first record.',action}:{icon?:ReactNode;title?:string;description?:string;action?:ReactNode}) { return <div className="empty"><div className="empty-icon">{icon||<Search size={26}/>}</div><h3>{title}</h3><p>{description}</p>{action}</div>; }
export function Skeleton({className=''}:{className?:string}) { return <div className={cn('skeleton',className)} aria-hidden="true"/>; }
export function Toast({title,description,type='success',onClose}:{title:string;description?:string;type?:string;onClose:()=>void}) { const closeRef=useRef(onClose);closeRef.current=onClose;useEffect(()=>{const t=setTimeout(()=>closeRef.current(),4500);return()=>clearTimeout(t);},[]);return <div className={cn('toast',`toast-${type}`)} role="status"><div className="toast-icon">{type==='error'?<AlertCircle size={20}/>:type==='info'?<Info size={20}/>:<Check size={20}/>}</div><div><strong>{title}</strong>{description&&<p>{description}</p>}</div><IconButton onClick={onClose} aria-label="Dismiss notification"><X size={16}/></IconButton></div>; }
export function SectionHeading({title,subtitle,action}:{title:string;subtitle?:string;action?:ReactNode}) { return <div className="section-heading"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>; }
export function TextLink({children,onClick}:{children:ReactNode;onClick:()=>void}) { return <button type="button" className="text-link" onClick={onClick}>{children}<ArrowUpRight size={15}/></button>; }
