---
phase: 1
title: "Add auth form translation keys"
status: done
priority: P2
effort: "30m"
dependencies: []
---

# Phase 1: Add auth form translation keys

## Overview

Add `signIn`, `signUp`, and `verify` key sections to both `en/auth.json` and `vi/auth.json`. These cover every hardcoded string found in the two form components.

## Related Code Files

- Modify: `apps/web/src/i18n/locales/en/auth.json`
- Modify: `apps/web/src/i18n/locales/vi/auth.json`

## Implementation Steps

1. Open `apps/web/src/i18n/locales/en/auth.json` — append these keys alongside existing `landing`/`footer`:

```json
"signIn": {
  "title": "Welcome Back",
  "subtitle": "Sign in to your WriteBuddy account",
  "email": "Email",
  "emailPlaceholder": "your.email@example.com",
  "password": "Password",
  "passwordPlaceholder": "Enter your password",
  "forgotPassword": "Forgot password?",
  "submit": "Sign In",
  "submitting": "Signing in...",
  "orContinueWith": "Or continue with",
  "continueWithGoogle": "Continue with Google",
  "noAccount": "Don't have an account?",
  "signUpLink": "Sign up",
  "errors": {
    "fillAll": "Please fill in all fields",
    "invalidEmail": "Please enter a valid email address",
    "signInFailed": "Sign in failed. Please try again.",
    "googleFailed": "Google sign in failed."
  }
},
"signUp": {
  "title": "Create Account",
  "subtitle": "Start your IELTS journey with AI-powered feedback",
  "firstName": "First Name",
  "firstNamePlaceholder": "First name",
  "lastName": "Last Name",
  "lastNamePlaceholder": "Last name",
  "email": "Email",
  "emailPlaceholder": "your.email@example.com",
  "password": "Password",
  "passwordPlaceholder": "Create a strong password",
  "passwordHint": "Must be at least 8 characters long",
  "confirmPassword": "Confirm Password",
  "confirmPasswordPlaceholder": "Confirm your password",
  "terms": "I agree to the Terms of Service and Privacy Policy",
  "submit": "Create Account",
  "submitting": "Creating account...",
  "orContinueWith": "Or continue with",
  "continueWithGoogle": "Continue with Google",
  "hasAccount": "Already have an account?",
  "signInLink": "Sign in",
  "errors": {
    "fillAll": "Please fill in all fields",
    "invalidEmail": "Please enter a valid email address",
    "passwordLength": "Password must be at least 8 characters long",
    "passwordMismatch": "Passwords do not match",
    "acceptTerms": "Please accept the terms and conditions",
    "signUpFailed": "Sign up failed. Please try again.",
    "googleFailed": "Google sign up failed."
  }
},
"verify": {
  "title": "Verify Your Email",
  "subtitle": "We sent a verification code to {{email}}",
  "submit": "Verify Email",
  "submitting": "Verifying...",
  "resendCode": "Resend code",
  "backToSignUp": "Back to sign up",
  "errors": {
    "incompleteCode": "Please enter the full verification code",
    "verifyFailed": "Verification failed. Please try again.",
    "resendFailed": "Failed to resend code. Please try again."
  }
}
```

2. Open `apps/web/src/i18n/locales/vi/auth.json` — append the same structure translated to Vietnamese:

```json
"signIn": {
  "title": "Chào mừng trở lại",
  "subtitle": "Đăng nhập vào tài khoản WriteBuddy của bạn",
  "email": "Email",
  "emailPlaceholder": "email@example.com",
  "password": "Mật khẩu",
  "passwordPlaceholder": "Nhập mật khẩu",
  "forgotPassword": "Quên mật khẩu?",
  "submit": "Đăng nhập",
  "submitting": "Đang đăng nhập...",
  "orContinueWith": "Hoặc tiếp tục với",
  "continueWithGoogle": "Tiếp tục với Google",
  "noAccount": "Chưa có tài khoản?",
  "signUpLink": "Đăng ký",
  "errors": {
    "fillAll": "Vui lòng điền đầy đủ thông tin",
    "invalidEmail": "Vui lòng nhập email hợp lệ",
    "signInFailed": "Đăng nhập thất bại. Vui lòng thử lại.",
    "googleFailed": "Đăng nhập Google thất bại."
  }
},
"signUp": {
  "title": "Tạo tài khoản",
  "subtitle": "Bắt đầu hành trình IELTS với phản hồi từ AI",
  "firstName": "Tên",
  "firstNamePlaceholder": "Tên",
  "lastName": "Họ",
  "lastNamePlaceholder": "Họ",
  "email": "Email",
  "emailPlaceholder": "email@example.com",
  "password": "Mật khẩu",
  "passwordPlaceholder": "Tạo mật khẩu mạnh",
  "passwordHint": "Phải có ít nhất 8 ký tự",
  "confirmPassword": "Xác nhận mật khẩu",
  "confirmPasswordPlaceholder": "Xác nhận mật khẩu",
  "terms": "Tôi đồng ý với Điều khoản dịch vụ và Chính sách bảo mật",
  "submit": "Tạo tài khoản",
  "submitting": "Đang tạo tài khoản...",
  "orContinueWith": "Hoặc tiếp tục với",
  "continueWithGoogle": "Tiếp tục với Google",
  "hasAccount": "Đã có tài khoản?",
  "signInLink": "Đăng nhập",
  "errors": {
    "fillAll": "Vui lòng điền đầy đủ thông tin",
    "invalidEmail": "Vui lòng nhập email hợp lệ",
    "passwordLength": "Mật khẩu phải có ít nhất 8 ký tự",
    "passwordMismatch": "Mật khẩu không khớp",
    "acceptTerms": "Vui lòng chấp nhận điều khoản dịch vụ",
    "signUpFailed": "Đăng ký thất bại. Vui lòng thử lại.",
    "googleFailed": "Đăng ký Google thất bại."
  }
},
"verify": {
  "title": "Xác minh Email",
  "subtitle": "Chúng tôi đã gửi mã xác minh đến {{email}}",
  "submit": "Xác minh Email",
  "submitting": "Đang xác minh...",
  "resendCode": "Gửi lại mã",
  "backToSignUp": "Quay lại đăng ký",
  "errors": {
    "incompleteCode": "Vui lòng nhập đầy đủ mã xác minh",
    "verifyFailed": "Xác minh thất bại. Vui lòng thử lại.",
    "resendFailed": "Không thể gửi lại mã. Vui lòng thử lại."
  }
}
```

## Success Criteria

- [ ] `en/auth.json` has `signIn`, `signUp`, `verify` top-level sections with all keys
- [ ] `vi/auth.json` has the same structure with Vietnamese translations
- [ ] No existing keys (`landing`, `footer`) are removed or broken
