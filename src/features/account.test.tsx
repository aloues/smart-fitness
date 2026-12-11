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
  signUp.mockResolvedValue({ data: { session: null }, error: null })
  render(<AuthForm onSkip={() => {}} />)
  const go = screen.getAllByRole('button', { name: 'Crear cuenta' }).at(-1)!
  await u.type(screen.getByLabelText('Correo'), 'a@ejemplo.com')
  await u.type(screen.getByLabelText('Contraseña'), 'una-clave-larga')
  await u.click(screen.getByRole('checkbox', { name: /términos/ }))
  expect(go).toBeDisabled()
  expect(screen.getByRole('button', { name: /Usar sin cuenta/ })).toBeDisabled()
  await u.click(screen.getByRole('checkbox', { name: /privacidad/ }))
  await u.click(go)
  expect(signUp).toHaveBeenCalledOnce()
  expect(consentLog()).toMatchObject([
    { doc: 'terminos', how: 'casillas al crear la cuenta' },
    { doc: 'privacidad', how: 'casillas al crear la cuenta' },
  ])
  expect(await screen.findByText(/Te enviamos un correo/)).toBeInTheDocument()
})

it('borrar la cuenta pide confirmar, y con la contraseña mal no da por borrado nada', async () => {
  const u = userEvent.setup()
  const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  deleteAccount.mockRejectedValue(new Error('Invalid login credentials'))
  render(<DeleteAccount email="a@ejemplo.com" />)
  await u.click(screen.getByText('Borrar mi cuenta y mis datos'))
  await u.type(screen.getByLabelText(/Tu contraseña/), 'x')
  await u.click(screen.getByRole('button', { name: 'Borrar para siempre' }))
  expect(deleteAccount).not.toHaveBeenCalled()
  await u.click(screen.getByRole('button', { name: 'Borrar para siempre' }))
  expect(deleteAccount).toHaveBeenCalledWith('a@ejemplo.com', 'x')
  expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.')
  expect(ask).toHaveBeenCalledTimes(2)
})
