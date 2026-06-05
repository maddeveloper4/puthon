"use client"

import { useQuery } from "@tanstack/react-query"
import { useParams, useRouter } from "next/navigation"
import { request } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { ArrowLeft, RefreshCw, AlertTriangle, CheckCircle, Play, FileText, Calendar } from "lucide-react"

export default function JobDetailsPage() {
  const params = useParams()
  const router = useRouter()
  const jobId = params.id as string

  // Query details, auto-polling if job is active
  const { data: job, isLoading, isError, refetch } = useQuery<any>({
    queryKey: ["job", jobId],
    queryFn: () => request(`/api/v1/jobs/${jobId}`),
    refetchInterval: (query) => {
      const data = query.state.data as any
      const isTransitioning = data && ["pending", "uploaded", "processing"].includes(data.status)
      return isTransitioning ? 2000 : false
    }
  })

  const getStatusDisplay = (status: string) => {
    const base = "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold uppercase tracking-wider border"
    switch (status) {
      case "pending":
        return <span className={`${base} bg-yellow-950/20 text-yellow-450 border-yellow-500/20`}><RefreshCw className="h-4 w-4 animate-spin" /> Pending Ingestion</span>
      case "uploaded":
        return <span className={`${base} bg-blue-950/20 text-blue-450 border-blue-500/20`}><CheckCircle className="h-4 w-4" /> Uploaded to S3</span>
      case "processing":
        return <span className={`${base} bg-purple-950/20 text-purple-450 border-purple-500/20`}><Play className="h-4 w-4 animate-pulse" /> Processing CSV</span>
      case "completed":
        return <span className={`${base} bg-green-950/20 text-green-450 border-green-500/20`}><CheckCircle className="h-4 w-4" /> All Orders Succeeded</span>
      case "partial_success":
        return <span className={`${base} bg-amber-950/20 text-amber-500 border-amber-500/20`}><AlertTriangle className="h-4 w-4" /> Completed with Errors</span>
      case "failed":
        return <span className={`${base} bg-red-950/20 text-red-450 border-red-500/20`}><AlertTriangle className="h-4 w-4" /> Ingestion Failed</span>
      default:
        return <span className={`${base} bg-slate-950/20 text-slate-450 border-slate-500/20`}>{status}</span>
    }
  }

  const formatTime = (isoString?: string) => {
    if (!isoString) return "N/A"
    return new Date(isoString).toLocaleString()
  }

  // Helper to calculate duration in seconds
  const getDuration = () => {
    if (!job?.started_at || !job?.completed_at) return null
    const start = new Date(job.started_at).getTime()
    const end = new Date(job.completed_at).getTime()
    return ((end - start) / 1000).toFixed(1)
  }

  return (
    <div className="flex-1 flex flex-col p-6 max-w-4xl mx-auto w-full space-y-6">
      {/* Back button */}
      <div>
        <Button variant="ghost" size="sm" onClick={() => router.push("/dashboard")} className="gap-2 -ml-2 text-slate-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to Dashboard
        </Button>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-4">
          <RefreshCw className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-slate-400">Fetching job properties...</p>
        </div>
      ) : isError ? (
        <Card className="border-red-500/20 bg-red-950/10">
          <CardContent className="text-center py-12">
            <AlertTriangle className="h-10 w-10 mx-auto text-red-400 mb-3" />
            <h3 className="text-lg font-bold text-white">Job not found</h3>
            <p className="text-sm text-slate-400 mt-1">This job ID is either invalid or does not belong to your account.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Header Card */}
          <Card className="border-white/5 bg-slate-950/30 backdrop-blur-md">
            <CardHeader className="flex flex-row justify-between items-start gap-4">
              <div>
                <span className="text-xs font-mono text-slate-500">JOB ID</span>
                <h2 className="text-xl font-bold font-mono text-white select-all">{job.id}</h2>
                <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
                  <FileText className="h-3 w-3" /> S3 Key: <span className="font-mono text-slate-500 break-all">{job.s3_key}</span>
                </p>
              </div>
              <div>{getStatusDisplay(job.status)}</div>
            </CardHeader>
          </Card>

          {/* Stats Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="border-white/5 bg-slate-950/30 backdrop-blur-md">
              <CardContent className="pt-6">
                <div className="text-center">
                  <p className="text-sm font-semibold text-slate-400">Total Rows Detected</p>
                  <p className="text-4xl font-extrabold text-white mt-2">{job.total_rows}</p>
                  <p className="text-xs text-slate-500 mt-1">Header excluded</p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-white/5 bg-slate-950/30 backdrop-blur-md border-b-green-500/30">
              <CardContent className="pt-6">
                <div className="text-center">
                  <p className="text-sm font-semibold text-green-450">Successfully Inserted</p>
                  <p className="text-4xl font-extrabold text-green-450 mt-2">{job.success_rows}</p>
                  {job.total_rows > 0 && (
                    <p className="text-xs text-slate-500 mt-1">
                      {((job.success_rows / job.total_rows) * 100).toFixed(1)}% success rate
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border-white/5 bg-slate-950/30 backdrop-blur-md border-b-red-500/30">
              <CardContent className="pt-6">
                <div className="text-center">
                  <p className="text-sm font-semibold text-red-400">Validation Failures</p>
                  <p className="text-4xl font-extrabold text-red-400 mt-2">{job.error_rows}</p>
                  {job.error_rows > 0 ? (
                    <Button 
                      variant="link" 
                      onClick={() => router.push(`/jobs/${job.id}/errors`)}
                      className="text-xs text-red-400 mt-1 p-0 hover:text-red-300 underline"
                    >
                      View Error Log
                    </Button>
                  ) : (
                    <p className="text-xs text-slate-500 mt-1">No errors recorded</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Timestamps Card */}
          <Card className="border-white/5 bg-slate-950/30 backdrop-blur-md">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary" /> Processing Timeline
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="grid grid-cols-2 py-2 border-b border-white/5">
                <span className="text-slate-400">Created At</span>
                <span className="text-white font-medium">{formatTime(job.created_at)}</span>
              </div>
              <div className="grid grid-cols-2 py-2 border-b border-white/5">
                <span className="text-slate-400">Started Processing</span>
                <span className="text-white font-medium">{formatTime(job.started_at)}</span>
              </div>
              <div className="grid grid-cols-2 py-2 border-b border-white/5">
                <span className="text-slate-400">Completed At</span>
                <span className="text-white font-medium">{formatTime(job.completed_at)}</span>
              </div>
              {getDuration() && (
                <div className="grid grid-cols-2 py-2">
                  <span className="text-slate-400">Total Processing Time</span>
                  <span className="text-primary font-bold">{getDuration()} seconds</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Large Primary Action Button */}
          {job.error_rows > 0 && (
            <div className="flex justify-end pt-2">
              <Button 
                variant="destructive"
                className="font-bold flex gap-2"
                onClick={() => router.push(`/jobs/${job.id}/errors`)}
              >
                <AlertTriangle className="h-4 w-4" /> Inspect Validation Errors
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
