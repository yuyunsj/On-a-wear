const KEY = 'lastViewedCategory'

export const getLastViewedCategory = () => sessionStorage.getItem(KEY)

export const setLastViewedCategory = (id: string) => sessionStorage.setItem(KEY, id)
