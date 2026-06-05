"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as zod from "zod"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMutation } from "@tanstack/react-query"
import { request } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card"

const signupSchema = zod.object({
  email: zod.string().email("Invalid email address"),
  password: zod.string().min(6, "Password must be at least 6 characters"),
})

type SignupForm = zod.infer<typeof signupSchema>

export default function SignupPage() {
  const router = useRouter()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  
  const { register, handleSubmit, formState: { errors } } = useForm<SignupForm>({
    resolver: zodResolver(signupSchema),
    defaultValues: { email: "", password: "" }
  })
  
  const mutation = useMutation({
    mutationFn: async (data: SignupForm) => {
      return request("/api/v1/auth/signup", {
        method: "POST",
        body: JSON.stringify(data),
      })
    },
    onSuccess: () => {
      setSuccess(true)
      setTimeout(() => {
        router.push("/login")
      }, 2000)
    },
    onError: (err: any) => {
      setErrorMsg(err.message || "An error occurred during sign up")
    }
  })
  
  const onSubmit = (data: SignupForm) => {
    setErrorMsg(null)
    mutation.mutate(data)
  }
  
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md border-white/5 bg-slate-950/40 shadow-2xl backdrop-blur-md">
        <CardHeader className="space-y-1 text-center">
          <CardTitle className="text-3xl font-extrabold tracking-tight text-white bg-gradient-to-r from-violet-400 to-indigo-400 bg-clip-text text-transparent">
            Create Account
          </CardTitle>
          <CardDescription className="text-slate-400">
            Sign up to get started processing orders
          </CardDescription>
        </CardHeader>
        {success ? (
          <CardContent className="space-y-4 py-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-950/40 border border-green-500/30 text-green-400">
              ✓
            </div>
            <h3 className="text-lg font-semibold text-white">Sign up successful!</h3>
            <p className="text-sm text-slate-400">Redirecting you to login page...</p>
          </CardContent>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)}>
            <CardContent className="space-y-4">
              {errorMsg && (
                <div className="rounded-lg bg-red-950/40 border border-red-500/30 p-3 text-sm text-red-400">
                  {errorMsg}
                </div>
              )}
              
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-350" htmlFor="email">
                  Email
                </label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-xs text-red-400 mt-1">{errors.email.message}</p>
                )}
              </div>
              
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-350" htmlFor="password">
                  Password
                </label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-xs text-red-400 mt-1">{errors.password.message}</p>
                )}
              </div>
            </CardContent>
            <CardFooter className="flex flex-col space-y-4">
              <Button
                className="w-full font-semibold"
                type="submit"
                disabled={mutation.isPending}
              >
                {mutation.isPending ? "Creating account..." : "Sign Up"}
              </Button>
              <p className="text-xs text-center text-slate-400">
                Already have an account?{" "}
                <Link className="text-primary hover:text-primary-hover font-medium underline" href="/login">
                  Sign in
                </Link>
              </p>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  )
}
