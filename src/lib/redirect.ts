/** 跳转到登录页。抽离为独立模块便于测试替换。 */
export function redirectToSignIn() {
  window.location.replace('/sign-in')
}
