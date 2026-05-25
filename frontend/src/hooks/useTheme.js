import { useSelector, useDispatch } from 'react-redux'
import { toggleTheme, setTheme } from '@/store/slices/themeSlice'

export const useTheme = () => {
  const dispatch = useDispatch()
  const theme = useSelector((state) => state.theme.theme)

  const changeTheme = () => dispatch(toggleTheme())
  const setNewTheme = (theme) => dispatch(setTheme(theme))

  return { theme, changeTheme, setNewTheme }
}
