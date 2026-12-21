import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Combine,
  FilePlus2,
  FileText,
  FolderOpen,
  ImagePlus,
  Loader2,
  ListOrdered,
  Minimize2,
  RotateCw,
  Scissors,
  TextCursorInput
} from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card'
import { Checkbox } from '@renderer/components/ui/checkbox'
import { Input } from '@renderer/components/ui/input'
import { Select } from '@renderer/components/ui/select'
import { parsePageRanges } from '../../../../shared/schemas/pdf'
import type { PdfInspection, PdfOperationResult } from '../../../../shared/schemas/pdf'

type ToolKey =
  | 'merge'
  | 'split'
  | 'extractPages'
  | 'reorder'
  | 'rotate'
  | 'compress'
  | 'images'
  | 'extractText'
  | 'createDocx'
  | 'extractDocxText'

const tools: Array<{ key: ToolKey; label: string; icon: typeof FileText }> = [
  { key: 'merge', label: 'Birleştir', icon: Combine },
  { key: 'split', label: 'Böl', icon: Scissors },
  { key: 'extractPages', label: 'Sayfa Çıkar', icon: FileText },
  { key: 'reorder', label: 'Sırala', icon: ListOrdered },
  { key: 'rotate', label: 'Döndür', icon: RotateCw },
  { key: 'compress', label: 'Sıkıştır', icon: Minimize2 },
  { key: 'images', label: 'Görsellerden PDF', icon: ImagePlus },
  { key: 'extractText', label: 'Metin Çıkar', icon: TextCursorInput },
  { key: 'createDocx', label: 'Word Oluştur', icon: FilePlus2 },
  { key: 'extractDocxText', label: "Word'den Metin", icon: FileText }
]

function formatBytes(bytes?: number): string {
  if (bytes === undefined) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function pathName(path: string): string {
  return path.split(/[\\/]/).pop() || path
}

export function PdfPage(): React.JSX.Element {
  const [activeTool, setActiveTool] = useState<ToolKey>('merge')
  const [input, setInput] = useState('')
  const [inputs, setInputs] = useState<string[]>([])
  const [images, setImages] = useState<string[]>([])
  const [outputPath, setOutputPath] = useState('')
  const [outputDir, setOutputDir] = useState('')
  const [rangesText, setRangesText] = useState('1-3')
  const [splitMode, setSplitMode] = useState<'ranges' | 'everyPage'>('ranges')
  const [prefix, setPrefix] = useState('bolum')
  const [orderText, setOrderText] = useState('1, 2, 3')
  const [degrees, setDegrees] = useState<'90' | '180' | '270'>('90')
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('fit')
  const [title, setTitle] = useState('')
  const [paragraphsText, setParagraphsText] = useState('')
  const [overwrite, setOverwrite] = useState(false)
  const [inspections, setInspections] = useState<PdfInspection[]>([])
  const [result, setResult] = useState<PdfOperationResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const selectedTool = tools.find((tool) => tool.key === activeTool) ?? tools[0]
  const usesPdfInput = !['images', 'createDocx', 'extractDocxText'].includes(activeTool)
  const inputPaths =
    activeTool === 'merge' ? inputs : activeTool === 'images' ? images : input ? [input] : []
  const parsedRanges = useMemo(() => {
    if (!['split', 'extractPages', 'rotate'].includes(activeTool))
      return { pages: [] as number[], error: '' }
    const expressions =
      activeTool === 'split'
        ? rangesText
            .split(/\r?\n/)
            .map((range) => range.trim())
            .filter(Boolean)
        : [rangesText]
    if (activeTool === 'split' && expressions.length === 0) {
      return { pages: [], error: 'En az bir sayfa aralığı girin' }
    }
    try {
      const pages = expressions.flatMap((expression) => parsePageRanges(expression))
      return { pages, error: '' }
    } catch (rangeError) {
      return {
        pages: [] as number[],
        error: rangeError instanceof Error ? rangeError.message : 'Geçersiz aralık'
      }
    }
  }, [activeTool, rangesText])

  function clearFeedback(): void {
    setError('')
    setResult(null)
    setInspections([])
  }

  async function pickPdf(multiple: boolean): Promise<void> {
    clearFeedback()
    const response = await window.api.pdf.pickPdfFiles()
    if (!response.ok) return setError(response.error)
    const selected = response.data ?? []
    if (!selected.length) return
    if (multiple) setInputs(selected)
    else setInput(selected[0])
  }

  async function pickImageFiles(): Promise<void> {
    clearFeedback()
    const response = await window.api.pdf.pickImages()
    if (!response.ok) return setError(response.error)
    if (response.data) setImages(response.data)
  }

  async function pickDocx(): Promise<void> {
    clearFeedback()
    const response = await window.api.files.pickFiles()
    if (!response.ok) return setError(response.error)
    const selected = response.data?.find((path) => path.toLowerCase().endsWith('.docx'))
    if (selected) setInput(selected)
    else if (response.data?.length) setError('DOCX dosyası seçilmedi')
  }

  async function pickOutput(defaultName: string): Promise<void> {
    const response = await window.api.pdf.pickOutputPath(defaultName)
    if (!response.ok) return setError(response.error)
    if (response.data) setOutputPath(response.data)
  }

  async function pickOutputFolder(): Promise<void> {
    const response = await window.api.files.pickFolder()
    if (!response.ok) return setError(response.error)
    if (response.data) setOutputDir(response.data)
  }

  async function inspectPdf(paths: string[]): Promise<PdfInspection[]> {
    const checked: PdfInspection[] = []
    for (const path of paths) {
      const response = await window.api.pdf.inspect(path)
      if (!response.ok) throw new Error(response.error)
      checked.push(response.data)
    }
    setInspections(checked)
    return checked
  }

  async function execute(): Promise<void> {
    clearFeedback()
    setBusy(true)
    try {
      if (usesPdfInput) {
        if (!inputPaths.length) throw new Error('Önce PDF dosyası seçin')
        await inspectPdf(inputPaths)
      }
      if (
        overwrite &&
        !window.confirm('Hedef dosya mevcutsa üzerine yazılmasına izin verilsin mi?')
      ) {
        throw new Error('Üzerine yazma onayı verilmedi')
      }

      let response
      switch (activeTool) {
        case 'merge':
          if (!outputPath) throw new Error('Çıktı dosyası seçin')
          response = await window.api.pdf.merge({ inputs, outputPath, overwrite })
          break
        case 'split':
          if (!outputDir) throw new Error('Çıktı klasörü seçin')
          if (splitMode === 'ranges' && parsedRanges.error) throw new Error(parsedRanges.error)
          response = await window.api.pdf.split({
            input,
            mode: splitMode,
            ranges:
              splitMode === 'ranges'
                ? rangesText
                    .split(/\r?\n/)
                    .map((range) => range.trim())
                    .filter(Boolean)
                : undefined,
            outputDir,
            prefix: prefix || undefined,
            overwrite
          })
          break
        case 'extractPages':
          if (!outputPath) throw new Error('Çıktı dosyası seçin')
          if (parsedRanges.error) throw new Error(parsedRanges.error)
          response = await window.api.pdf.extractPages({
            input,
            pages: rangesText,
            outputPath,
            overwrite
          })
          break
        case 'reorder': {
          if (!outputPath) throw new Error('Çıktı dosyası seçin')
          const order = orderText.split(',').map((page) => Number(page.trim()))
          response = await window.api.pdf.reorderPages({ input, order, outputPath, overwrite })
          break
        }
        case 'rotate':
          if (!outputPath) throw new Error('Çıktı dosyası seçin')
          if (parsedRanges.error) throw new Error(parsedRanges.error)
          response = await window.api.pdf.rotatePages({
            input,
            pages: rangesText,
            degrees: Number(degrees) as 90 | 180 | 270,
            outputPath,
            overwrite
          })
          break
        case 'compress':
          if (!outputPath) throw new Error('Çıktı dosyası seçin')
          response = await window.api.pdf.compress({ input, outputPath, overwrite })
          break
        case 'images':
          if (!images.length) throw new Error('Önce PNG/JPG görsellerini seçin')
          if (!outputPath) throw new Error('Çıktı dosyası seçin')
          response = await window.api.pdf.imagesToPdf({ images, outputPath, pageSize })
          break
        case 'extractText':
          response = await window.api.pdf.extractText({
            input,
            outputPath: outputPath || undefined
          })
          break
        case 'createDocx':
          if (!outputPath) throw new Error('Çıktı dosyası seçin')
          response = await window.api.pdf.createDocx({
            outputPath,
            title: title || undefined,
            paragraphs: paragraphsText.split(/\r?\n/)
          })
          break
        case 'extractDocxText':
          if (!input) throw new Error('Önce DOCX dosyası seçin')
          response = await window.api.pdf.extractDocxText({
            input,
            outputPath: outputPath || undefined
          })
          break
      }
      if (!response) throw new Error('İşlem başlatılamadı')
      if (!response.ok) throw new Error(response.error)
      setResult(response.data)
    } catch (operationError) {
      setError(operationError instanceof Error ? operationError.message : 'İşlem başarısız oldu')
    } finally {
      setBusy(false)
    }
  }

  function selectTool(key: ToolKey): void {
    setActiveTool(key)
    clearFeedback()
    setOutputPath('')
    setInput('')
    setInputs([])
    setImages([])
    setOverwrite(false)
  }

  const defaultOutputName =
    activeTool === 'createDocx'
      ? 'belge.docx'
      : activeTool === 'extractText' || activeTool === 'extractDocxText'
        ? 'metin.txt'
        : 'cikti.pdf'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">PDF ve Belge Araçları</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          PDF ve DOCX dosyalarını çevrimdışı işleyin. Orijinal dosyalar değiştirilmez; her işlem
          yeni çıktı üretir.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Araçlar</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1 p-2 pt-0">
            {tools.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => selectTool(key)}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                  activeTool === key
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <selectedTool.icon className="h-4 w-4" aria-hidden="true" />
                {selectedTool.label}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {activeTool === 'merge' && (
                <FilePicker
                  label="PDF dosyaları"
                  files={inputs}
                  onPick={() => void pickPdf(true)}
                />
              )}
              {['images'].includes(activeTool) && (
                <FilePicker
                  label="PNG/JPG görselleri"
                  files={images}
                  onPick={() => void pickImageFiles()}
                />
              )}
              {activeTool === 'createDocx' && (
                <>
                  <Field label="Başlık (isteğe bağlı)">
                    <Input
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="Belge başlığı"
                    />
                  </Field>
                  <Field label="Paragraflar (her satır ayrı paragraf)">
                    <textarea
                      value={paragraphsText}
                      onChange={(event) => setParagraphsText(event.target.value)}
                      rows={7}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      placeholder="İlk paragraf&#10;İkinci paragraf"
                    />
                  </Field>
                </>
              )}
              {activeTool === 'extractDocxText' && (
                <FilePicker
                  label="DOCX belgesi"
                  files={input ? [input] : []}
                  onPick={() => void pickDocx()}
                />
              )}
              {usesPdfInput && activeTool !== 'merge' && activeTool !== 'images' && (
                <FilePicker
                  label="PDF dosyası"
                  files={input ? [input] : []}
                  onPick={() => void pickPdf(false)}
                />
              )}

              {activeTool === 'split' && (
                <>
                  <Field label="Bölme yöntemi">
                    <Select
                      value={splitMode}
                      onChange={(event) =>
                        setSplitMode(event.target.value as 'ranges' | 'everyPage')
                      }
                    >
                      <option value="ranges">Sayfa aralıklarına göre</option>
                      <option value="everyPage">Her sayfa ayrı PDF</option>
                    </Select>
                  </Field>
                  {splitMode === 'ranges' && (
                    <RangeField
                      value={rangesText}
                      onChange={setRangesText}
                      error={parsedRanges.error}
                      multiline
                    />
                  )}
                  <Field label="Dosya adı öneki">
                    <Input
                      value={prefix}
                      onChange={(event) => setPrefix(event.target.value)}
                      placeholder="bolum"
                    />
                  </Field>
                  <PathField
                    label="Çıktı klasörü"
                    value={outputDir}
                    onChange={setOutputDir}
                    onPick={() => void pickOutputFolder()}
                    buttonLabel="Klasör seç"
                  />
                </>
              )}
              {['extractPages', 'rotate'].includes(activeTool) && (
                <RangeField
                  value={rangesText}
                  onChange={setRangesText}
                  error={parsedRanges.error}
                />
              )}
              {activeTool === 'reorder' && (
                <Field label="Yeni sıra (sayfa numaralarını virgülle ayırın)">
                  <Input
                    value={orderText}
                    onChange={(event) => setOrderText(event.target.value)}
                    placeholder="3, 1, 2"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Tüm sayfalar bir kez kullanılmalı; ör. 3, 1, 2.
                  </p>
                </Field>
              )}
              {activeTool === 'rotate' && (
                <Field label="Döndürme açısı">
                  <Select
                    value={degrees}
                    onChange={(event) => setDegrees(event.target.value as '90' | '180' | '270')}
                  >
                    <option value="90">90°</option>
                    <option value="180">180°</option>
                    <option value="270">270°</option>
                  </Select>
                </Field>
              )}
              {activeTool === 'images' && (
                <Field label="Sayfa boyutu">
                  <Select
                    value={pageSize}
                    onChange={(event) => setPageSize(event.target.value as 'fit' | 'a4' | 'letter')}
                  >
                    <option value="fit">Görsele uydur</option>
                    <option value="a4">A4</option>
                    <option value="letter">Letter</option>
                  </Select>
                </Field>
              )}
              {activeTool !== 'split' &&
                activeTool !== 'extractText' &&
                activeTool !== 'extractDocxText' && (
                  <PathField
                    label="Çıktı dosyası"
                    value={outputPath}
                    onChange={setOutputPath}
                    onPick={() => void pickOutput(defaultOutputName)}
                    buttonLabel="Dosya seç"
                  />
                )}
              {['extractText', 'extractDocxText'].includes(activeTool) && (
                <PathField
                  label="Metin çıktısı (isteğe bağlı; boş bırakılırsa ekranda gösterilir)"
                  value={outputPath}
                  onChange={setOutputPath}
                  onPick={() => void pickOutput('metin.txt')}
                  buttonLabel="Kaydet"
                />
              )}
              {activeTool !== 'images' &&
                activeTool !== 'extractText' &&
                activeTool !== 'createDocx' &&
                activeTool !== 'extractDocxText' && (
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={overwrite}
                      onChange={(event) => setOverwrite(event.target.checked)}
                    />
                    Hedef varsa üzerine yaz (çalıştırırken ayrıca onay sorulur)
                  </label>
                )}
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => void execute()} disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {busy ? 'İşleniyor…' : `${selectedTool.label} işlemini başlat`}
                </Button>
                {inspections.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    Ön inceleme:{' '}
                    {inspections
                      .map(
                        (item) =>
                          `${item.pageCount} sayfa · ${formatBytes(item.size)}${item.encrypted ? ' · şifreli' : ''}`
                      )
                      .join(' / ')}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </div>
          )}
          {result && <ResultCard result={result} />}
        </div>
      </div>
    </div>
  )
}

function Field({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  )
}

function FilePicker({
  label,
  files,
  onPick
}: {
  label: string
  files: string[]
  onPick: () => void
}): React.JSX.Element {
  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={onPick}>
          <FolderOpen className="h-4 w-4" />
          Dosya seç
        </Button>
        {files.length ? (
          <span className="text-xs text-muted-foreground">{files.map(pathName).join(' · ')}</span>
        ) : (
          <span className="text-xs text-muted-foreground">Dosya seçilmedi</span>
        )}
      </div>
    </div>
  )
}

function PathField({
  label,
  value,
  onChange,
  onPick,
  buttonLabel
}: {
  label: string
  value: string
  onChange: (value: string) => void
  onPick: () => void
  buttonLabel: string
}): React.JSX.Element {
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Tam çıktı yolu"
        />
        <Button type="button" variant="outline" onClick={onPick} className="shrink-0">
          {buttonLabel}
        </Button>
      </div>
    </Field>
  )
}

function RangeField({
  value,
  onChange,
  error,
  multiline = false
}: {
  value: string
  onChange: (value: string) => void
  error: string
  multiline?: boolean
}): React.JSX.Element {
  return (
    <Field
      label={
        multiline
          ? 'Sayfa aralıkları (her satır ayrı çıktı; biçim: 1-3 veya 5)'
          : 'Sayfalar (ör. 1-3,5)'
      }
    >
      {multiline ? (
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={3}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      ) : (
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="1-3,5"
        />
      )}
      {error ? (
        <span className="block text-xs text-destructive">{error}</span>
      ) : (
        <span className="block text-xs text-emerald-500">
          Aralık biçimi geçerli ({new Set(parsePageRanges(value.split(/\r?\n/)[0] || '1')).size}{' '}
          sayfa)
        </span>
      )}
    </Field>
  )
}

function ResultCard({ result }: { result: PdfOperationResult }): React.JSX.Element {
  const outputs = result.outputPaths ?? (result.outputPath ? [result.outputPath] : [])
  const isCompression = result.operations.some((operation) => operation.opType === 'pdf_compress')
  const compression =
    isCompression && result.sizeBefore !== undefined && result.sizeAfter !== undefined
      ? result.sizeBefore === 0
        ? 0
        : Math.round((1 - result.sizeAfter / result.sizeBefore) * 100)
      : null
  return (
    <Card className="border-emerald-500/30">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          İşlem tamamlandı
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {outputs.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Çıktı</p>
            {outputs.map((path) => (
              <p key={path} className="break-all">
                {path}
              </p>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          {result.pageCount !== undefined && <span>Sayfa: {result.pageCount}</span>}
          {result.sizeBefore !== undefined && <span>Önce: {formatBytes(result.sizeBefore)}</span>}
          {result.sizeAfter !== undefined && <span>Sonra: {formatBytes(result.sizeAfter)}</span>}
          {compression !== null && <span>Sıkıştırma farkı: {compression}%</span>}
          {result.textLength !== undefined && <span>Metin: {result.textLength} karakter</span>}
        </div>
        {result.text !== undefined && (
          <textarea
            readOnly
            value={result.text}
            rows={10}
            aria-label="Çıkarılan metin"
            className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
          />
        )}
        {result.operations.length > 0 && (
          <p className="text-xs text-muted-foreground">
            İşlem geçmişine {result.operations.length} kayıt eklendi.
          </p>
        )}
        {isCompression && result.sizeBefore !== undefined && result.sizeAfter !== undefined && (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <AlertTriangle className="h-3 w-3" />
            Temel sıkıştırma yalnızca PDF nesneleri ve metadata üzerinde çalışır; görseller yeniden
            örneklenmez.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
