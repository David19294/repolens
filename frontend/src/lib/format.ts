/** Creates every number and date format for one locale, such as `en` or `es`. */
export function createFormatters(locale: string) {
  const number = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const wholePercent = new Intl.NumberFormat(locale, { style: 'percent' })
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' })
  // Weeks are plain dates, which JavaScript reads as midnight UTC.
  const week = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })

  return {
    formatNumber: (value: number) => number.format(value),

    /** Formats a derived value, such as an average, with at most one decimal. */
    formatDecimal: (value: number) =>
      value > 0 && value < 0.1 ? `<${decimal.format(0.1)}` : decimal.format(value),

    /** Formats a percentage without rounding a small share to 0% or a large one to 100%. */
    formatPercentage: (value: number) => {
      if (value > 0 && value < 0.1) return `<${percent.format(0.001)}`
      if (value < 100 && value > 99.9) return `>${percent.format(0.999)}`
      return percent.format(value / 100)
    },

    formatWholePercentage: (value: number) => wholePercent.format(value / 100),

    formatDay: (value: string) => day.format(new Date(value)),
    formatTime: (value: string | number) => time.format(new Date(value)),
    formatWeek: (value: string) => week.format(new Date(value)),
    formatMonth: (value: string) => month.format(new Date(value)),
  }
}

export type Formatters = ReturnType<typeof createFormatters>
