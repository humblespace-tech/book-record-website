import Head from 'next/head'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import styles from '../styles/styles/Home.module.css'
import { useAuth } from '../lib/AuthContext'

export default function Home() {
        const { isAdmin, logout } = useAuth()
        const [books, setBooks] = useState([])
        const [loading, setLoading] = useState(true)
        const [editingBook, setEditingBook] = useState(null)
        const [editForm, setEditForm] = useState({
                    title: '', author: '', isbn: '', genre: '', rating: '', notes: '', pages: '', coverUrl: '', dateFinished: '', favouriteQuote: ''
        })
        const [editMessage, setEditMessage] = useState('')
        const [currentReadId, setCurrentReadId] = useState(null)
        const [surpriseBook, setSurpriseBook] = useState(null)

    const handleSurprise = () => {
        if (books.length === 0) return
        const randomIndex = Math.floor(Math.random() * books.length)
        setSurpriseBook(books[randomIndex])
    }

    const fetchBooks = () => {
                fetch('/api/books')
                    .then(res => res.json())
                    .then(data => {
                                        setBooks(data)
                                        setLoading(false)
                    })
                    .catch(() => setLoading(false))
    }

    const fetchCurrentRead = () => {
                fetch('/api/current-read')
                    .then(res => res.json())
                    .then(data => {
                                        setCurrentReadId(data ? data.bookId : null)
                    })
                    .catch(() => {})
    }

    useEffect(() => {
                fetchBooks()
                fetchCurrentRead()
    }, [])

    const currentReadBook = currentReadId ? books.find(b => b._id === currentReadId) : null

    const deleteBook = async (id, title) => {
                if (!confirm(`Are you sure you want to delete "${title}"?`)) return
                try {
                                const res = await fetch('/api/books?id=' + id, { method: 'DELETE' })
                                if (res.ok) {
                                                    setBooks(books.filter(b => b._id !== id))
                                                    if (id === currentReadId) clearCurrentRead()
                                }
                } catch (err) {
                                alert('Failed to delete book')
                }
    }

    const setCurrentRead = async (bookId) => {
                try {
                    const res = await fetch('/api/current-read', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ bookId }),
                    })
                    if (res.ok) setCurrentReadId(bookId)
                } catch (err) {
                    console.error('Failed to set current read')
                }
    }

    const clearCurrentRead = async () => {
                try {
                    const res = await fetch('/api/current-read', { method: 'DELETE' })
                    if (res.ok) setCurrentReadId(null)
                } catch (err) {
                    console.error('Failed to clear current read')
                }
    }

    const openEditModal = (book) => {
                setEditingBook(book)
                setEditForm({
                                title: book.title || '',
                                author: book.author || '',
                                isbn: book.isbn || '',
                                genre: book.genre || '',
                                rating: book.rating ? String(book.rating) : '',
                                notes: book.notes || '',
                                pages: book.pages ? String(book.pages) : '',
                                coverUrl: book.coverUrl || '',
                                dateFinished: book.dateFinished || '',
                                favouriteQuote: book.favouriteQuote || ''
                })
                setEditMessage('')
    }

    const closeEditModal = () => {
                setEditingBook(null)
                setEditMessage('')
    }

    const GENRE_OPTIONS = ['Fiction', 'Non-Fiction', 'Science', 'History', 'Fantasy', 'Mystery', 'Philosophy', 'Business', 'Self-help', 'Life', 'Marketing', 'Other']

    const handleEditChange = (e) => {
                const { name, value } = e.target
                setEditForm(prev => ({ ...prev, [name]: value }))
    }

    const toggleEditGenre = (g) => {
                setEditForm(prev => {
                    const current = prev.genre ? prev.genre.split(', ').filter(Boolean) : []
                    const updated = current.includes(g) ? current.filter(x => x !== g) : [...current, g]
                    return { ...prev, genre: updated.join(', ') }
                })
    }

    const handleEditSubmit = async (e) => {
                e.preventDefault()
                setEditMessage('')
                try {
                                const res = await fetch('/api/books?id=' + editingBook._id, {
                                                    method: 'PUT',
                                                    headers: { 'Content-Type': 'application/json' },
                                                    body: JSON.stringify(editForm),
                                })
                                if (res.ok) {
                                                    setEditMessage('Book updated successfully!')
                                                    fetchBooks()
                                                    setTimeout(() => closeEditModal(), 1000)
                                } else {
                                                    const data = await res.json()
                                                    setEditMessage(data.error || 'Failed to update book')
                                }
                } catch (err) {
                                setEditMessage('Something went wrong')
                }
    }

    return (
                <div className={styles.container}>
            <Head>
                        <title>Humblespace</title>
                    <meta name="description" content="Manage your book collection" />
                        <link rel="icon" href="/favicon.ico" />
        </Head>

            <main className={styles.main}>
                <h1 className={styles.title}>
                    Humblespace
                        </h1>
                <p className={styles.description}>
                    Life in books
                        </p>
                <p className={styles.telegramLink}>
                    Join me on <a href="https://t.me/humblespace" target="_blank" rel="noopener noreferrer" className={styles.telegramAnchor}>Telegram</a>
                </p>

                {isAdmin && (
                    <div style={{ textAlign: 'right', width: '100%', maxWidth: '900px', marginBottom: '0.5rem' }}>
                        <button onClick={logout} style={{ background: 'none', border: 'none', color: '#D4774E', cursor: 'pointer', fontSize: '0.9rem', fontFamily: "'Merriweather', Georgia, serif", fontWeight: '600' }}>Logout</button>
                    </div>
                )}

                <div className={styles.navButtons}>
                    <Link href="/search" className={styles.navBtn}>
                        Search & Filter
                    </Link>
                    <Link href="/statistics" className={styles.navBtn}>
                        Statistics
                    </Link>
                    <Link href="/quotes" className={styles.navBtn}>
                        Favourite Quotes
                    </Link>
                    <Link href="/to-read" className={styles.navBtn}>
                        Reading List
                    </Link>
                    <button onClick={handleSurprise} className={styles.surpriseBtn}>
                        🎲 Surprise Me!
                    </button>
                </div>

                {isAdmin && (
                <Link href="/add-book">
                                            <button className={styles.addBookBtn}>+ Add a Book</button>
                        </Link>
                )}

                {currentReadBook && (
                    <section className={styles.currentReadSection}>
                        <h2 className={styles.currentReadTitle}>Currently Reading</h2>
                        <div className={styles.currentReadCard}>
                            {currentReadBook.coverUrl ? (
                                <div className={styles.currentReadCover}>
                                    <img src={currentReadBook.coverUrl} alt={currentReadBook.title + ' cover'} className={styles.currentReadCoverImage} />
                                </div>
                            ) : (
                                <div className={styles.currentReadCoverPlaceholder}>
                                    <span className={styles.coverPlaceholderIcon}>📖</span>
                                </div>
                            )}
                            <div className={styles.currentReadInfo}>
                                <h3 className={styles.currentReadBookTitle}>{currentReadBook.title}</h3>
                                <p className={styles.currentReadBookAuthor}>by {currentReadBook.author}</p>
                                {currentReadBook.genre && (
                                    <div className={styles.currentReadGenres}>
                                        {currentReadBook.genre.split(', ').map((g, i) => (
                                            <span key={i} className={styles.bookGenre}>{g}</span>
                                        ))}
                                    </div>
                                )}
                                {isAdmin && (
                                    <button onClick={clearCurrentRead} className={styles.clearCurrentReadBtn}>
                                        Remove Current Read
                                    </button>
                                )}
                            </div>
                        </div>
                    </section>
                )}

                <section className={styles.collectionSection}>
                    <h2 className={styles.collectionTitle}>My Book Collection</h2>
{loading ? (
                            <p className={styles.loadingText}>Loading books...</p>
                        ) : books.length === 0 ? (
                            <p className={styles.loadingText}>No books yet. Add your first book!</p>
                     ) : (
                                                 <div className={styles.bookGrid}>
                         {books.map((book) => (
                                                         <div key={book._id} className={styles.bookCard}>
                     {book.coverUrl && (
                                                                 <div className={styles.bookCover}>
                                            <img src={book.coverUrl} alt={book.title + ' cover'} className={styles.coverImage} loading="lazy" decoding="async" />
    </div>
                                    )}
{!book.coverUrl && (
                                            <div className={styles.bookCoverPlaceholder}>
                                            <span className={styles.coverPlaceholderIcon}>📖</span>
    </div>
                                     )}
                                    <div className={styles.bookCardContent}>
                                    <h3 className={styles.bookTitle}>{book.title}</h3>
                                    <p className={styles.bookAuthor}>by {book.author}</p>
{book.genre && book.genre.split(', ').map((g, i) => <span key={i} className={styles.bookGenre}>{g}</span>)}
 {book.rating > 0 && (
                                             <p className={styles.bookRating}>
 {'★'.repeat(book.rating)}{'☆'.repeat(5 - book.rating)}
 </p>
                                     )}
{book.dateFinished && <p className={styles.bookDateFinished}>Finished: {new Date(book.dateFinished).toLocaleDateString()}</p>}
{book.notes && <p className={styles.bookNotes}>{book.notes}</p>}
{book.favouriteQuote && (
                                    <div className={styles.bookQuote}>
                                        <span className={styles.quoteIcon}>&ldquo;</span>
                                        <p className={styles.quoteText}>{book.favouriteQuote}</p>
                                    </div>
)}
                                     {isAdmin && (
                                     <div className={styles.bookActions}>
                                        <button onClick={() => openEditModal(book)} className={styles.editBtn}>Edit</button>
                                        <button onClick={() => deleteBook(book._id, book.title)} className={styles.deleteBtn}>Delete</button>
                                        {book._id !== currentReadId ? (
                                            <button onClick={() => setCurrentRead(book._id)} className={styles.setCurrentReadBtn}>📖 Reading</button>
                                        ) : (
                                            <span className={styles.currentReadIndicator}>Currently Reading</span>
                                        )}
    </div>
                                     )}
    </div>
    </div>
                            ))}
                                </div>
                    )}
</section>
                        </main>

{editingBook && (
                    <div className={styles.modalOverlay} onClick={closeEditModal}>
                        <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                            <div className={styles.modalHeader}>
                            <h2 className={styles.modalTitle}>Edit Book</h2>
                            <button onClick={closeEditModal} className={styles.modalClose}>&times;</button>
    </div>
{editMessage && (
                                <p className={styles.editMessage} style={{
                                    background: editMessage.includes('success') ? 'rgba(168,181,160,0.2)' : 'rgba(180,80,80,0.15)',
                                    borderColor: editMessage.includes('success') ? '#A8B5A0' : '#b45050'
}}>{editMessage}</p>
                        )}
                        <form onSubmit={handleEditSubmit} className={styles.editForm}>
                            <div className={styles.editRow}>
                                <div className={styles.editField}>
                                    <label className={styles.editLabel}>Title *</label>
                                    <input name="title" value={editForm.title} onChange={handleEditChange} required className={styles.editInput} />
                            </div>
                                <div className={styles.editField}>
                                    <label className={styles.editLabel}>Author *</label>
                                    <input name="author" value={editForm.author} onChange={handleEditChange} required className={styles.editInput} />
                            </div>
                            </div>
                            <div className={styles.editRow}>
                                <div className={styles.editField}>
                                    <label className={styles.editLabel}>ISBN</label>
                                    <input name="isbn" value={editForm.isbn} onChange={handleEditChange} className={styles.editInput} />
                            </div>
                            </div>
                            <div className={styles.editField}>
                                <label className={styles.editLabel}>Genre</label>
                                <div className={styles.editGenrePills}>
                                    {GENRE_OPTIONS.map(g => {
                                        const selected = editForm.genre ? editForm.genre.split(', ').includes(g) : false
                                        return (
                                            <button key={g} type="button" onClick={() => toggleEditGenre(g)} className={selected ? styles.editGenrePillSelected : styles.editGenrePill}>
                                                {g}
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>
                            <div className={styles.editRow}>
                                <div className={styles.editField}>
                                    <label className={styles.editLabel}>Rating (1-5)</label>
                                    <select name="rating" value={editForm.rating} onChange={handleEditChange} className={styles.editInput}>
                                        <option value="">No rating</option>
                                        <option value="1">1</option>
                                        <option value="2">2</option>
                                        <option value="3">3</option>
                                        <option value="4">4</option>
                                        <option value="5">5</option>
                            </select>
                            </div>
                                <div className={styles.editField}>
                                    <label className={styles.editLabel}>Pages</label>
                                    <input name="pages" type="number" value={editForm.pages} onChange={handleEditChange} className={styles.editInput} min="0" />
                            </div>
                            </div>
                            <div className={styles.editField}>
                                <label className={styles.editLabel}>Cover Image URL</label>
                                <input name="coverUrl" value={editForm.coverUrl && !editForm.coverUrl.startsWith('data:') ? editForm.coverUrl : ''} onChange={handleEditChange} className={styles.editInput} placeholder="https://example.com/cover.jpg" />
                            </div>
                            <div className={styles.editField}>
                                <label className={styles.editLabel}>Upload Cover Image</label>
                                <p style={{fontSize: '0.78rem', color: '#8B7E66', fontFamily: "'Lora', Georgia, serif", margin: '0 0 0.4rem 0', fontStyle: 'italic'}}>Upload a JPG if no cover was found automatically</p>
                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => {
                                        const file = e.target.files[0]
                                        if (!file) return
                                        if (file.size > 3 * 1024 * 1024) {
                                            setEditMessage('Image is too large. Please use an image under 3MB.')
                                            return
                                        }
                                        const reader = new FileReader()
                                        reader.onloadend = () => {
                                            setEditForm(prev => ({ ...prev, coverUrl: reader.result }))
                                            setEditMessage('Cover image uploaded!')
                                        }
                                        reader.readAsDataURL(file)
                                    }}
                                    className={styles.editInput}
                                    style={{cursor: 'pointer'}}
                                />
                                {editForm.coverUrl && (
                                    <div style={{marginTop: '0.5rem', textAlign: 'center'}}>
                                        <img src={editForm.coverUrl} alt="Cover preview" style={{maxWidth: '80px', height: 'auto', borderRadius: '8px', boxShadow: '0 2px 8px rgba(62,39,35,0.15)'}} />
                                    </div>
                                )}
                            </div>
                            <div className={styles.editField}>
                                <label className={styles.editLabel}>Date Finished</label>
                                <input name="dateFinished" type="date" value={editForm.dateFinished} onChange={handleEditChange} className={styles.editInput} />
                            </div>
                            <div className={styles.editField}>
                                <label className={styles.editLabel}>Notes</label>
                                <textarea name="notes" value={editForm.notes} onChange={handleEditChange} className={styles.editInput} style={{ minHeight: '70px' }} />
                            </div>
                            <div className={styles.editField}>
                                <label className={styles.editLabel}>Favourite Quote</label>
                                <textarea name="favouriteQuote" value={editForm.favouriteQuote} onChange={handleEditChange} className={styles.editInput} style={{ minHeight: '70px' }} placeholder="A favourite quote from the book" />
                            </div>
                            <div className={styles.editFormButtons}>
                                <button type="button" onClick={closeEditModal} className={styles.cancelBtn}>Cancel</button>
                                <button type="submit" className={styles.saveBtn}>Save Changes</button>
                            </div>
                            </form>
                            </div>
                            </div>
            )}

            {surpriseBook && (
                <div className={styles.surpriseOverlay} onClick={() => setSurpriseBook(null)}>
                    <div className={styles.surpriseCard} onClick={e => e.stopPropagation()}>
                        <button className={styles.surpriseClose} onClick={() => setSurpriseBook(null)}>&times;</button>
                        <h3 className={styles.surpriseHeading}>Your next read could be...</h3>
                        <div className={styles.surpriseContent}>
                            {surpriseBook.coverUrl ? (
                                <img src={surpriseBook.coverUrl} alt={surpriseBook.title} className={styles.surpriseCover} />
                            ) : (
                                <div className={styles.surpriseCoverPlaceholder}>📖</div>
                            )}
                            <div className={styles.surpriseInfo}>
                                <h2 className={styles.surpriseTitle}>{surpriseBook.title}</h2>
                                <p className={styles.surpriseAuthor}>by {surpriseBook.author}</p>
                                {surpriseBook.genre && (
                                    <div className={styles.surpriseGenres}>
                                        {surpriseBook.genre.split(', ').map((g, i) => (
                                            <span key={i} className={styles.surpriseGenreBadge}>{g}</span>
                                        ))}
                                    </div>
                                )}
                                {surpriseBook.rating > 0 && (
                                    <p className={styles.surpriseRating}>
                                        {'★'.repeat(surpriseBook.rating)}{'☆'.repeat(5 - surpriseBook.rating)}
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className={styles.surpriseActions}>
                            <button className={styles.surpriseTryAgain} onClick={handleSurprise}>Try Again</button>
                            <button className={styles.surpriseDismiss} onClick={() => setSurpriseBook(null)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            <footer className={styles.footer}>
                <p>&ldquo;A reader lives a thousand lives before they die.&rdquo; &mdash; George R.R. Martin</p>
                </footer>
                </div>
    )
}
