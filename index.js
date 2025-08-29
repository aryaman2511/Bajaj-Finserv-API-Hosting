
const express = require('express');
const app = express();
const port = process.env.PORT || 3000;


app.use(express.json());
app.get('/health', (req, res) => {
    res.status(200).json({
        is_success: true,
        message: 'API is active'
    });
});


app.post('/bfhl', (req, res) => {
    try {
        const { data } = req.body;

       
        if (!Array.isArray(data)) {
            return res.status(400).json({
                is_success: false,
                error: 'Input must be an array'
            });
        }

       
        const odd_numbers = [];
        const even_numbers = [];
        const alphabets = [];
        const special_characters = [];
        let sum = 0;

       
        data.forEach(item => {
            const strItem = String(item);
            
           
            if (!isNaN(strItem) && strItem.trim() !== '') {
                const num = parseFloat(strItem);
                sum += num;
                if (num % 2 === 0) {
                    even_numbers.push(strItem);
                } else {
                    odd_numbers.push(strItem);
                }
            }
           
            else if (/^[a-zA-Z]+$/.test(strItem)) {
                alphabets.push(strItem.toUpperCase());
            }
            
            else {
                special_characters.push(strItem);
            }
        });

        
        let concat_string = '';
        const allAlphabets = alphabets.join('').split('').reverse();
        for (let i = 0; i < allAlphabets.length; i++) {
            concat_string += i % 2 === 0 ? allAlphabets[i].toUpperCase() : allAlphabets[i].toLowerCase();
        }

        
        res.status(200).json({
            is_success: true,
            user_id: "john_doe_17091999",
            email: "john@xyz.com",
            roll_number: "ABCD123",
            odd_numbers,
            even_numbers,
            alphabets,
            special_characters,
            sum: sum.toString(),
            concat_string
        });
    } catch (error) {
        res.status(500).json({
            is_success: false,
            error: 'Internal server error'
        });
    }
});


app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});