type TestHost = {
  cosmoxTestDialog?: boolean
  chrome?: { webview?: EventTarget & { postMessage(value: string): void } }
}

export function confirmModelTests(count: number, unknown: number): Promise<boolean> {
  const desktop = window as Window & TestHost
  const host = desktop.chrome?.webview
  if (desktop.cosmoxTestDialog && host) {
    return new Promise(resolve => {
      const id = crypto.randomUUID()
      const prefix = 'tests-result:' + id + ':'
      function receive(event: Event) {
        const value = (event as MessageEvent).data
        if (typeof value !== 'string' || !value.startsWith(prefix)) return
        host?.removeEventListener('message', receive)
        resolve(value === prefix + 'run')
      }
      host.addEventListener('message', receive)
      host.postMessage('confirm-tests:' + id + ':' + count + ':' + unknown)
    })
  }
  return new Promise(resolve => {
    const dialog = document.createElement('dialog')
    dialog.className = 'test-confirm'
    dialog.setAttribute('aria-labelledby','test-heading')
    dialog.setAttribute('aria-describedby','test-description')
    dialog.innerHTML = '<form method="dialog"><h2 id="test-heading"></h2><p id="test-description"></p><footer><button value="cancel" autofocus>Cancel</button><button value="run"></button></footer></form>'
    dialog.querySelector('h2')!.textContent = 'Test ' + count + (count === 1 ? ' model?' : ' models?')
    dialog.querySelector('p')!.textContent = 'Each model receives one short prompt. Free pricing is unconfirmed for ' + unknown + (unknown === 1 ? ' model.' : ' models.') + ' Your provider may charge credits for these tests.'
    dialog.querySelector('button[value=run]')!.textContent = count === 1 ? 'Run test' : 'Run tests'
    dialog.addEventListener('close', () => {
      dialog.remove()
      resolve(dialog.returnValue === 'run')
    }, {once:true})
    document.body.append(dialog)
    dialog.showModal()
  })
}
