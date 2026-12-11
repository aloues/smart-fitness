import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { CONSENTS, consentLog } from '../data/consent'
import { AuthForm, DeleteAccount } from './Account'

const { signUp, signIn, deleteAccount } = vi.hoisted(() => ({ signUp: vi.fn(), signIn: vi.fn(), deleteAccount: vi.fn() }))
vi.mock('../data/sync', async (o) => ({ ...(await o<object>()), cloud: { auth: { signUp, signInWithPassword: signIn } }, deleteAccount }))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.removeItem(CONSENTS)
})

it('crear cuenta exige las dos casillas, una por una, y anota cómo se aceptó', async () => {
  const u = userEvent.setup()
  signUp.mockResolvedValueOnce({ data: {}, error: new Error('User already registered') }).mockResolvedValue({ data: { user: { id: 'u' }, session: null }, error: null })
  render(<AuthForm onSkip={() => {}} />)
  const go = screen.getAllByRole('button', { name: 'Crear cuenta' }).at(-1)!
  await u.type(screen.getByLabelText('Correo'), 'a@ejemplo.com')
  await u.type(screen.getByLabelText('Contraseña'), 'una-clave-larga')
  await u.click(screen.getByRole('checkbox', { name: /términos/ }))
  expect(go).toBeDisabled()
  expect(screen.getByRole('button', { name: /Usar sin cuenta/ })).toBeDisabled()
  await u.click(screen.getByRole('checkbox', { name: /privacidad/ }))
  await u.click(go)
  expect(await screen.findByText(/ya tiene cuenta/)).toBeInTheDocument()
  expect(consentLog()).toHaveLength(0) // un intento fallido no acepta en nombre de nadie
  await u.click(go)
  expect(await screen.findByText(/Te enviamos un correo/)).toBeInTheDocument()
  expect(consentLog()).toMatchObject([
    { doc: 'terminos', how: 'casillas al crear la cuenta', uid: 'u' },
    { doc: 'privacidad', how: 'casillas al crear la cuenta', uid: 'u' },
  ])
})

it('borrar la cuenta pide confirmar, y con la contraseña mal no da por borrado nada', async () => {
  const u = userEvent.setup()
  const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  deleteAccount.mockRejectedValue(new Error('Invalid login credentials'))
  render(<DeleteAccount uid="u" email="a@ejemplo.com" />)
  await u.click(screen.getByText('Borrar mi cuenta y mis datos'))
  await u.type(screen.getByLabelText(/Tu contraseña/), 'x')
  await u.click(screen.getByRole('button', { name: 'Borrar para siempre' }))
  expect(deleteAccount).not.toHaveBeenCalled()
  await u.click(screen.getByRole('button', { name: 'Borrar para siempre' }))
  expect(deleteAccount).toHaveBeenCalledWith('u', 'a@ejemplo.com', 'x')
  expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.')
  expect(ask).toHaveBeenCalledTimes(2)
})

it('quien entró con Google borra su cuenta sin contraseña', async () => {
  const u = userEvent.setup()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  deleteAccount.mockResolvedValue(undefined)
  render(<DeleteAccount uid="u" email="a@ejemplo.com" google />)
  await u.click(screen.getByText('Borrar mi cuenta y mis datos'))
  expect(screen.queryByLabelText(/Tu contraseña/)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Confirmar con Google' })).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Borrar para siempre' }))
  expect(deleteAccount).toHaveBeenCalledWith('u', 'a@ejemplo.com', undefined)
})
