const deleteProduct = (btn) => {
    if (!confirm('Are you sure you want to delete this product? This action cannot be undone.')) {
        return;
    }
    
    const prodId = btn.parentNode.querySelector('[name=productId]').value;
    const csrf = btn.parentNode.querySelector('[name=_csrf]').value;
    const productElement = btn.closest('article');
    
    // Disable button and show loading state
    btn.disabled = true;
    const originalText = btn.textContent;
    btn.textContent = 'Deleting...';

    fetch('/admin/product/'+ prodId, {
        method:'DELETE',
        headers: {
            'x-csrf-token': csrf
        }
    }).then(result => {
        return result.json();
    })
    .then(data => {
        if (data.message === 'Success') {
            productElement.parentNode.removeChild(productElement);
        } else {
            alert('Failed to delete product. Please try again.');
            btn.disabled = false;
            btn.textContent = originalText;
        }
    })
    .catch(err => {
        console.log(err);
        alert('An error occurred. Please try again.');
        btn.disabled = false;
        btn.textContent = originalText;
    });
};
