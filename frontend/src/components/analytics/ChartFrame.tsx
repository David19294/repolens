import { Component, Suspense, type ReactNode } from 'react'
import { useI18n } from '../../i18n/context'
import { Skeleton } from '../Skeleton'

interface Props {
  /** Reserves space so the page does not move when the chart appears. */
  height: number
  children: ReactNode
}

/** Loads a chart on demand and keeps its failures away from the rest of the page. */
export class ChartFrame extends Component<Props, { hasFailed: boolean }> {
  state = { hasFailed: false }

  static getDerivedStateFromError() {
    return { hasFailed: true }
  }

  render() {
    if (this.state.hasFailed) {
      return <ChartFailure />
    }
    return (
      <div style={{ height: this.props.height }}>
        <Suspense fallback={<Skeleton className="size-full" />}>
          {this.props.children}
        </Suspense>
      </div>
    )
  }
}

function ChartFailure() {
  const { t } = useI18n()
  return (
    <p role="alert" className="text-sm text-muted">
      {t.common.chartFailed}
    </p>
  )
}
