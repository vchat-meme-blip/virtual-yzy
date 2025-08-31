from flask import Flask

app = Flask(__name__)

@app.route('/')
def hello():
    return 'Flask is working!'

if __name__ == '__main__':
    print('Starting minimal Flask server...')
    app.run(host='0.0.0.0', port=9001)
    print('Flask server stopped.')
