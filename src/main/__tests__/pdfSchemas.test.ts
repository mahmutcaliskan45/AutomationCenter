import { describe, expect, it } from 'vitest'
import { parsePageRanges, splitRequestSchema } from '../../shared/schemas/pdf'

describe('PDF şemaları ve sayfa aralıkları', () => {
  it('1-3,5 biçimini bir tabanlı sayfa listesine çevirir', () => {
    expect(parsePageRanges('1-3,5')).toEqual([1, 2, 3, 5])
  })

  it('tek sayfayı ve tek aralıkları kabul eder', () => {
    expect(parsePageRanges('5')).toEqual([5])
    expect(parsePageRanges('7-9')).toEqual([7, 8, 9])
  })

  it.each(['', '1,,3', '1-a', '1--3', '-1', '0', '1-0'])(
    'geçersiz aralığı reddeder: %s',
    (value) => {
      expect(() => parsePageRanges(value)).toThrow()
    }
  )

  it('ters aralığı reddeder', () => {
    expect(() => parsePageRanges('4-2')).toThrow('Ters sayfa aralığı')
  })

  it('tekrar eden sayfayı reddeder', () => {
    expect(() => parsePageRanges('1-3,3')).toThrow('tekrar')
  })

  it('PDF sayfa sayısını aşan aralığı reddeder', () => {
    expect(() => parsePageRanges('1-4', 3)).toThrow('aşıyor')
  })

  it('split ranges modunda en az bir aralık ister', () => {
    expect(
      splitRequestSchema.safeParse({
        input: 'C:\\Users\\test\\in.pdf',
        mode: 'ranges',
        ranges: [],
        outputDir: 'C:\\Users\\test'
      }).success
    ).toBe(false)
  })

  it('split everyPage modunda ranges olmadan geçerlidir', () => {
    expect(
      splitRequestSchema.safeParse({
        input: 'C:\\Users\\test\\in.pdf',
        mode: 'everyPage',
        outputDir: 'C:\\Users\\test'
      }).success
    ).toBe(true)
  })
})
