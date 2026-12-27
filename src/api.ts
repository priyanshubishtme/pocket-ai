export async function call(url: string, data?: unknown) {
  const response = await fetch(
    '/api/' + url,
    data !== undefined
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-vouch': 'desk' },
          body: JSON.stringify(data),
        }
      : {},
  )
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(error.error || 'Could not reach the desk. Try again.')
  }
  return response
}
export async function get<T>(url: string, data?: unknown): Promise<T> {
  return (await call(url, data)).json()
}
export async function upload(files: File[]) {
  if (files.reduce((n, f) => n + f.size, 0) > 20 * 1024 * 1024)
    throw new Error('Choose files totalling 20 MB or less.')
  return Promise.all(
    files.map(async (f) => {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1])
        reader.onerror = () => reject(new Error('Cannot open ' + f.name))
        reader.readAsDataURL(f)
      })
      return { name: f.name, data }
    }),
  )
}
export async function download(run: string, revision: number, format: string) {
  const response = await call('export', { run, revision, format })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(await response.blob())
  a.download = 'vouch-' + run.slice(0, 8) + (format === 'csv' ? '-payments.csv' : '-audit.zip')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
