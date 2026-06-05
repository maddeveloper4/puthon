"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { useQuery, useMutation } from "@tanstack/react-query"
import { request, uploadToS3 } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { UploadCloud, LogOut, CheckCircle, AlertTriangle, Play, RefreshCw, ChevronLeft, ChevronRight, Eye } from "lucide-react"

export default function DashboardPage() {
  const router = useRouter()
  const [page, setPage] = useState(1)
  const [uploadState, setUploadState] = useState<{
    status: "idle" | "initializing" | "uploading" | "completing" | "success" | "error"
    message?: string
  }>({ status: "idle" })
  
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Redirect to login if token is missing
  useEffect(() => {
    const token = localStorage.getItem("token")
    if (!token) {
      router.replace("/login")
    }
  }, [router])

  // Fetch paginated jobs list
  const { data: jobs = [], isLoading, isError, refetch } = useQuery<any[]>({
    queryKey: ["jobs", page],
    queryFn: () => request(`/api/v1/jobs?page=${page}&limit=10`),
    // Poll every 3 seconds if any job is in transitioning states (pending, uploaded, processing)
    refetchInterval: (query) => {
      const data = query.state.data as any[] | undefined
      const isTransitioning = data?.some(job => 
        ["pending", "uploaded", "processing"].includes(job.status)
      )
      return isTransitioning ? 3000 : false
    }
  })

  // Mutation to initialize upload, upload to S3, and mark as complete
  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      // 1. Initialize Upload
      setUploadState({ status: "initializing", message: "Preparing secure upload link..." })
      const initRes = await request("/api/v1/uploads/init", {
        method: "POST",
        body: JSON.stringify({ file_name: file.name }),
      })
      
      const { job_id, upload_url } = initRes
      
      // 2. Upload to S3 directly
      setUploadState({ status: "uploading", message: "Uploading CSV directly to S3..." })
      await uploadToS3(upload_url, file)
      
      // 3. Complete Upload
      setUploadState({ status: "completing", message: "Enqueuing CSV worker process..." })
      await request(`/api/v1/uploads/${job_id}/complete`, {
        method: "POST",
      })
      
      return job_id
    },
    onSuccess: (jobId) => {
      setUploadState({ 
        status: "success", 
        message: "Upload completed successfully! Processing has started." 
      })
      refetch()
      // Clear message after a few seconds
      setTimeout(() => {
        setUploadState({ status: "idle" })
      }, 4000)
    },
    onError: (err: any) => {
      setUploadState({ 
        status: "error", 
        message: err.message || "Failed to upload file. Please try again." 
      })
    }
  })

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    
    if (file.type !== "text/csv" && !file.name.endsWith(".csv")) {
      setUploadState({ 
        status: "error", 
        message: "Invalid file type. Please select a .csv file." 
      })
      return
    }
    
    uploadMutation.mutate(file)
    // Reset file input value to allow selecting the same file again
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const triggerFileSelect = () => {
    fileInputRef.current?.click()
  }

  const handleLogout = () => {
    localStorage.removeItem("token")
    router.replace("/login")
  }

  const getStatusBadge = (status: string) => {
    const base = "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider backdrop-blur-xs border"
    
    switch (status) {
      case "pending":
        return <span className={`${base} bg-yellow-950/20 text-yellow-450 border-yellow-500/20`}><RefreshCw className="h-3 w-3 animate-spin" /> Pending</span>
      case "uploaded":
        return <span className={`${base} bg-blue-950/20 text-blue-450 border-blue-500/20`}><CheckCircle className="h-3 w-3" /> Uploaded</span>
      case "processing":
        return <span className={`${base} bg-purple-950/20 text-purple-450 border-purple-500/20`}><Play className="h-3 w-3 animate-pulse" /> Processing</span>
      case "completed":
        return <span className={`${base} bg-green-950/20 text-green-450 border-green-500/20`}><CheckCircle className="h-3 w-3" /> Completed</span>
      case "partial_success":
        return <span className={`${base} bg-amber-950/20 text-amber-500 border-amber-500/20`}><AlertTriangle className="h-3 w-3" /> Partial Success</span>
      case "failed":
        return <span className={`${base} bg-red-950/20 text-red-450 border-red-500/20`}><AlertTriangle className="h-3 w-3" /> Failed</span>
      default:
        return <span className={`${base} bg-slate-950/20 text-slate-450 border-slate-500/20`}>{status}</span>
    }
  }

  return (
    <div className="flex-1 flex flex-col p-6 max-w-6xl mx-auto w-full space-y-6">
      {/* Header */}
      <header className="flex justify-between items-center border-b border-white/5 pb-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight bg-gradient-to-r from-violet-400 to-indigo-400 bg-clip-text text-transparent">
            Order ingestion Portal
          </h1>
          <p className="text-xs text-slate-400 mt-1">Manage, upload, and track bulk order datasets</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleLogout} className="gap-2">
          <LogOut className="h-4 w-4" /> Logout
        </Button>
      </header>

      {/* Grid: Upload Zone and Actions */}
      <div className="grid grid-cols-1 gap-6">
        <Card className="border-white/5 bg-slate-950/30 backdrop-blur-md">
          <CardHeader>
            <CardTitle>CSV Ingestion</CardTitle>
            <CardDescription>
              Select an orders CSV to process. The file goes directly to secure cloud storage.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center">
            {/* Upload Area */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <div
              onClick={triggerFileSelect}
              className="w-full max-w-lg border border-dashed border-slate-700/60 bg-slate-900/10 hover:bg-slate-900/30 hover:border-primary/50 rounded-xl p-8 flex flex-col items-center justify-center cursor-pointer transition-all duration-300 group"
            >
              <div className="h-12 w-12 rounded-full bg-slate-800/60 flex items-center justify-center mb-4 group-hover:scale-110 group-hover:bg-primary/10 group-hover:text-primary transition-all duration-300">
                <UploadCloud className="h-6 w-6 text-slate-400 group-hover:text-primary" />
              </div>
              <p className="text-sm font-semibold text-white group-hover:text-primary transition-colors">
                Click to browse CSV file
              </p>
              <p className="text-xs text-slate-500 mt-1">
                CSV size up to 100MB (~100,000 orders)
              </p>
            </div>

            {/* Upload State Status Message */}
            {uploadState.status !== "idle" && (
              <div className={`mt-6 w-full max-w-lg p-3 rounded-lg border text-sm flex items-center gap-3 animate-fade-in ${
                uploadState.status === "error" 
                  ? "bg-red-950/20 border-red-500/20 text-red-400"
                  : uploadState.status === "success"
                  ? "bg-green-950/20 border-green-500/20 text-green-450"
                  : "bg-slate-950/50 border-white/5 text-slate-350"
              }`}>
                {(uploadState.status !== "success" && uploadState.status !== "error") && (
                  <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                )}
                {uploadState.status === "success" && <CheckCircle className="h-4 w-4 text-green-450" />}
                {uploadState.status === "error" && <AlertTriangle className="h-4 w-4 text-red-400" />}
                <span>{uploadState.message}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Jobs History Table */}
        <Card className="border-white/5 bg-slate-950/30 backdrop-blur-md">
          <CardHeader className="flex flex-row justify-between items-center">
            <div>
              <CardTitle>Ingestion Jobs</CardTitle>
              <CardDescription>All file upload runs and status tracking</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
              <RefreshCw className="h-3 w-3" /> Refresh
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <RefreshCw className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm text-slate-400">Loading jobs database...</p>
              </div>
            ) : isError ? (
              <div className="text-center py-12 border border-red-500/10 rounded-lg bg-red-950/10 p-4">
                <AlertTriangle className="h-8 w-8 mx-auto text-red-400 mb-2" />
                <h3 className="font-semibold text-white">Failed to load jobs</h3>
                <p className="text-sm text-slate-400 mt-1">Please try reloading the page.</p>
              </div>
            ) : jobs.length === 0 ? (
              <div className="text-center py-16 border border-white/5 rounded-lg bg-slate-950/10">
                <UploadCloud className="h-10 w-10 mx-auto text-slate-500 mb-3" />
                <h3 className="font-semibold text-white">No jobs found</h3>
                <p className="text-sm text-slate-400 mt-1">Upload your first CSV file to begin order processing.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Job ID</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Created At</TableHead>
                      <TableHead className="text-center">Total Rows</TableHead>
                      <TableHead className="text-center text-green-450">Success Rows</TableHead>
                      <TableHead className="text-center text-red-400">Error Rows</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {jobs.map((job) => (
                      <TableRow key={job.id} className="cursor-pointer hover:bg-slate-900/30 transition-colors">
                        <TableCell className="font-mono text-xs max-w-[140px] truncate text-slate-400">
                          {job.id}
                        </TableCell>
                        <TableCell>{getStatusBadge(job.status)}</TableCell>
                        <TableCell className="text-xs text-slate-400">
                          {new Date(job.created_at).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-center font-semibold text-white">{job.total_rows}</TableCell>
                        <TableCell className="text-center text-green-450 font-semibold">{job.success_rows}</TableCell>
                        <TableCell className="text-center text-red-450 font-semibold">{job.error_rows}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.push(`/jobs/${job.id}`)}
                            className="h-8 gap-1.5"
                          >
                            <Eye className="h-3.5 w-3.5" /> Details
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {/* Pagination Controls */}
                <div className="flex justify-between items-center pt-2">
                  <span className="text-xs text-slate-400">Page {page}</span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="h-8 px-2.5"
                    >
                      <ChevronLeft className="h-4 w-4" /> Prev
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => p + 1)}
                      disabled={jobs.length < 10}
                      className="h-8 px-2.5"
                    >
                      Next <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
