"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useParams, useRouter } from "next/navigation"
import { request } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { ArrowLeft, RefreshCw, AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react"

export default function JobErrorsPage() {
  const params = useParams()
  const router = useRouter()
  const jobId = params.id as string
  const [page, setPage] = useState(1)

  // Fetch paginated errors
  const { data: errors = [], isLoading, isError, refetch } = useQuery<any[]>({
    queryKey: ["jobErrors", jobId, page],
    queryFn: () => request(`/api/v1/jobs/${jobId}/errors?page=${page}&limit=15`),
  })

  return (
    <div className="flex-1 flex flex-col p-6 max-w-4xl mx-auto w-full space-y-6">
      {/* Navigation */}
      <div>
        <Button variant="ghost" size="sm" onClick={() => router.push(`/jobs/${jobId}`)} className="gap-2 -ml-2 text-slate-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to Job Details
        </Button>
      </div>

      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <AlertTriangle className="h-6 w-6 text-red-500" /> CSV Validation Errors
          </h1>
          <p className="text-xs text-slate-400 mt-1">Detailed row-by-row diagnostics report</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
          <RefreshCw className="h-3 w-3" /> Refresh
        </Button>
      </div>

      <Card className="border-white/5 bg-slate-950/30 backdrop-blur-md">
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <RefreshCw className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm text-slate-400">Loading error history...</p>
            </div>
          ) : isError ? (
            <div className="text-center py-12">
              <AlertTriangle className="h-10 w-10 mx-auto text-red-500 mb-3" />
              <h3 className="text-lg font-bold text-white">Error fetching audit log</h3>
              <p className="text-sm text-slate-400 mt-1">Please try again or go back to details page.</p>
            </div>
          ) : errors.length === 0 ? (
            <div className="text-center py-16">
              <div className="h-12 w-12 rounded-full bg-green-950/40 border border-green-500/20 flex items-center justify-center mx-auto mb-3 text-green-400 font-bold">
                ✓
              </div>
              <h3 className="text-lg font-semibold text-white">No Errors Recorded</h3>
              <p className="text-sm text-slate-400 mt-1">All rows parsed successfully. Check job counts on details page.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[120px]">Row Number</TableHead>
                    <TableHead>Error Diagnostics Details</TableHead>
                    <TableHead className="w-[200px] text-right">Detected At</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {errors.map((err) => (
                    <TableRow key={err.id}>
                      <TableCell className="font-semibold text-white">
                        {err.row_number === 0 ? "General File Error" : `Row ${err.row_number}`}
                      </TableCell>
                      <TableCell className="text-red-400 font-medium text-xs sm:text-sm">
                        {err.error_message}
                      </TableCell>
                      <TableCell className="text-right text-xs text-slate-500">
                        {new Date(err.created_at).toLocaleString()}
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
                    disabled={errors.length < 15}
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
  )
}
