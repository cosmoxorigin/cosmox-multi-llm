import { unzipSync, strFromU8 } from 'fflate'

function xml(bytes:Uint8Array) {
  const doc = new DOMParser().parseFromString(strFromU8(bytes),'application/xml')
  if(doc.querySelector('parsererror')) throw new Error('Unreadable Office document.')
  return doc
}
export async function readDocument(file:File) {
  if(file.size>10_000_000) throw new Error('Choose a document smaller than 10 MB.')
  const ext=file.name.split('.').pop()?.toLowerCase()
  if(ext==='pdf'){
    const pdf=await import('pdfjs-dist')
    const worker=await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdf.GlobalWorkerOptions.workerSrc=worker.default
    const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer())})
    try {
      const doc=await task.promise
      let text=''
      for(let i=1;i<=doc.numPages && text.length<60000;i++){
        const page=await doc.getPage(i)
        text+='\nPage '+i+'\n'+(await page.getTextContent()).items.map(x=>'str' in x?x.str:'').join(' ')
        page.cleanup()
      }
      if(!text.replace(/Page \d+/g,'').trim()) throw new Error('No selectable text. Use an image with a vision model in Chat.')
      return text
    } finally {await task.destroy()}
  }
  if(ext==='docx'||ext==='xlsx'){
    let size=0
    const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>{
      if(!/^(word\/document|xl\/sharedStrings|xl\/worksheets\/sheet\d+)\.xml$/.test(f.name)) return false
      size+=f.originalSize
      if(size>20_000_000) throw new Error('Expanded document exceeds 20 MB.')
      return true
    }})
    if(ext==='docx')return Array.from(xml(entries['word/document.xml']).getElementsByTagNameNS('*','p'),p=>p.textContent).join('\n')
    const shared=entries['xl/sharedStrings.xml']?Array.from(xml(entries['xl/sharedStrings.xml']).querySelectorAll('si'),el=>el.textContent):[]
    return Object.entries(entries).filter(([n])=>n.includes('worksheets')).map(([name,bytes])=>
      name+'\n'+Array.from(xml(bytes).querySelectorAll('row'),r=>Array.from(r.querySelectorAll('c'),c=>{
        const v=c.querySelector('v,is')?.textContent??''
        return c.getAttribute('r')+'='+(c.getAttribute('t')==='s'?shared[Number(v)]:v)
      }).join(' | ')).join('\n')).join('\n')
  }
  return file.text()
}
