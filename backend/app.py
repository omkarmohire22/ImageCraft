from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from PIL import Image, ImageFilter, ImageEnhance
import os
import uuid
import io
from datetime import datetime
import mimetypes

# Initialize Flask app
app = Flask(__name__)
CORS(app)  # Enable CORS for frontend communication

# Configuration
UPLOAD_FOLDER = 'uploads'
MAX_FILE_SIZE = 16 * 1024 * 1024  # 16MB max file size
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'webp'}

# Create upload directory if it doesn't exist
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

def allowed_file(filename):
    """Check if file extension is allowed"""
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def get_file_size(file):
    """Get file size in bytes"""
    file.seek(0, os.SEEK_END)
    size = file.tell()
    file.seek(0)
    return size

def apply_image_filters(image, options):
    """Apply various filters and transformations to the image"""
    
    # Convert to grayscale if requested
    if options.get('grayscale', False):
        if image.mode != 'L':
            image = image.convert('L')
    
    # Resize image if dimensions are specified
    if options.get('width') or options.get('height'):
        width = options.get('width')
        height = options.get('height')
        
        if width and height:
            # Resize to exact dimensions
            image = image.resize((int(width), int(height)), Image.Resampling.LANCZOS)
        elif width:
            # Resize maintaining aspect ratio based on width
            ratio = int(width) / image.width
            new_height = int(image.height * ratio)
            image = image.resize((int(width), new_height), Image.Resampling.LANCZOS)
        elif height:
            # Resize maintaining aspect ratio based on height
            ratio = int(height) / image.height
            new_width = int(image.width * ratio)
            image = image.resize((new_width, int(height)), Image.Resampling.LANCZOS)
    
    # Apply rotation if specified
    rotation = options.get('rotation', 0)
    if rotation and rotation != 0:
        image = image.rotate(-int(rotation), expand=True)
    
    # Apply brightness adjustment
    brightness = options.get('brightness', 1.0)
    if brightness != 1.0:
        enhancer = ImageEnhance.Brightness(image)
        image = enhancer.enhance(float(brightness))
    
    # Apply contrast adjustment
    contrast = options.get('contrast', 1.0)
    if contrast != 1.0:
        enhancer = ImageEnhance.Contrast(image)
        image = enhancer.enhance(float(contrast))
    
    # Apply blur filter
    blur = options.get('blur', 0)
    if blur > 0:
        image = image.filter(ImageFilter.GaussianBlur(radius=float(blur)))
    
    return image

@app.route('/')
def index():
    """Health check endpoint"""
    return jsonify({
        'status': 'success',
        'message': 'Image Converter API is running',
        'timestamp': datetime.now().isoformat()
    })

@app.route('/api/convert', methods=['POST'])
def convert_image():
    """Main image conversion endpoint"""
    try:
        # Check if file is present in request
        if 'file' not in request.files:
            return jsonify({'error': 'No file provided'}), 400
        
        file = request.files['file']
        
        # Check if file is selected
        if file.filename == '':
            return jsonify({'error': 'No file selected'}), 400
        
        # Validate file type
        if not allowed_file(file.filename):
            return jsonify({'error': 'Invalid file type. Allowed: ' + ', '.join(ALLOWED_EXTENSIONS)}), 400
        
        # Check file size
        if get_file_size(file) > MAX_FILE_SIZE:
            return jsonify({'error': f'File too large. Maximum size: {MAX_FILE_SIZE // (1024*1024)}MB'}), 400
        
        # Generate unique filename
        file_id = str(uuid.uuid4())
        original_filename = file.filename
        file_extension = original_filename.rsplit('.', 1)[1].lower()
        
        # Get conversion options from form data
        options = {
            'format': request.form.get('format', 'jpeg').lower(),
            'quality': int(request.form.get('quality', 85)),
            'grayscale': request.form.get('grayscale', 'false').lower() == 'true',
            'width': request.form.get('width'),
            'height': request.form.get('height'),
            'rotation': request.form.get('rotation', 0),
            'brightness': float(request.form.get('brightness', 1.0)),
            'contrast': float(request.form.get('contrast', 1.0)),
            'blur': float(request.form.get('blur', 0))
        }
        
        # Open and process the image
        image = Image.open(file.stream)
        
        # Get original image info
        original_info = {
            'width': image.width,
            'height': image.height,
            'mode': image.mode,
            'format': image.format
        }
        
        # Apply filters and transformations
        processed_image = apply_image_filters(image, options)
        
        # Handle format conversion
        output_format = options['format'].upper()
        if output_format == 'JPEG' and processed_image.mode in ('RGBA', 'LA', 'P'):
            # Convert RGBA/LA/P to RGB for JPEG
            background = Image.new('RGB', processed_image.size, (255, 255, 255))
            if processed_image.mode == 'P':
                processed_image = processed_image.convert('RGBA')
            background.paste(processed_image, mask=processed_image.split()[-1] if processed_image.mode in ('RGBA', 'LA') else None)
            processed_image = background
        
        # Save processed image to memory buffer
        output_buffer = io.BytesIO()
        save_kwargs = {}
        
        if output_format == 'JPEG':
            save_kwargs['quality'] = options['quality']
            save_kwargs['optimize'] = True
        elif output_format == 'PNG':
            save_kwargs['optimize'] = True
        elif output_format == 'WEBP':
            save_kwargs['quality'] = options['quality']
            save_kwargs['method'] = 6  # Best compression
        
        processed_image.save(output_buffer, format=output_format, **save_kwargs)
        output_buffer.seek(0)
        
        # Save to file system for download
        output_filename = f"{file_id}.{options['format']}"
        output_path = os.path.join(UPLOAD_FOLDER, output_filename)
        
        with open(output_path, 'wb') as f:
            f.write(output_buffer.getvalue())
        
        # Prepare response data
        processed_info = {
            'width': processed_image.width,
            'height': processed_image.height,
            'mode': processed_image.mode,
            'format': output_format
        }
        
        response_data = {
            'status': 'success',
            'message': 'Image converted successfully',
            'file_id': file_id,
            'filename': output_filename,
            'download_url': f'/api/download/{file_id}',
            'original_info': original_info,
            'processed_info': processed_info,
            'options_applied': options,
            'file_size': len(output_buffer.getvalue())
        }
        
        return jsonify(response_data)
        
    except Exception as e:
        return jsonify({
            'error': f'Image processing failed: {str(e)}'
        }), 500

@app.route('/api/download/<file_id>')
def download_file(file_id):
    """Download processed image"""
    try:
        # Find the file with matching ID (check all possible extensions)
        possible_extensions = ['jpeg', 'jpg', 'png', 'webp', 'bmp', 'tiff', 'gif']
        
        for ext in possible_extensions:
            filename = f"{file_id}.{ext}"
            file_path = os.path.join(UPLOAD_FOLDER, filename)
            
            if os.path.exists(file_path):
                mimetype = mimetypes.guess_type(file_path)[0]
                return send_file(
                    file_path,
                    as_attachment=True,
                    download_name=f"converted_image.{ext}",
                    mimetype=mimetype
                )
        
        return jsonify({'error': 'File not found'}), 404
        
    except Exception as e:
        return jsonify({'error': f'Download failed: {str(e)}'}), 500

@app.route('/api/formats')
def get_supported_formats():
    """Get list of supported input and output formats"""
    return jsonify({
        'input_formats': list(ALLOWED_EXTENSIONS),
        'output_formats': ['jpeg', 'png', 'webp', 'bmp', 'tiff']
    })

@app.route('/api/cleanup', methods=['POST'])
def cleanup_files():
    """Clean up old uploaded files (optional maintenance endpoint)"""
    try:
        import time
        current_time = time.time()
        deleted_count = 0
        
        for filename in os.listdir(UPLOAD_FOLDER):
            file_path = os.path.join(UPLOAD_FOLDER, filename)
            # Delete files older than 1 hour
            if os.path.getctime(file_path) < current_time - 3600:
                os.remove(file_path)
                deleted_count += 1
        
        return jsonify({
            'status': 'success',
            'message': f'Cleaned up {deleted_count} old files'
        })
    except Exception as e:
        return jsonify({'error': f'Cleanup failed: {str(e)}'}), 500

# Error handlers
@app.errorhandler(413)
def too_large(e):
    return jsonify({'error': 'File too large'}), 413

@app.errorhandler(404)
def not_found(e):
    return jsonify({'error': 'Endpoint not found'}), 404

@app.errorhandler(500)
def internal_error(e):
    return jsonify({'error': 'Internal server error'}), 500

if __name__ == '__main__':
    print("🚀 Starting Image Converter API...")
    print(f"📁 Upload folder: {os.path.abspath(UPLOAD_FOLDER)}")
    print(f"📊 Max file size: {MAX_FILE_SIZE // (1024*1024)}MB")
    print(f"📋 Allowed extensions: {', '.join(ALLOWED_EXTENSIONS)}")
    
    # Run the development server
    app.run(
        debug=True,
        host='0.0.0.0',
        port=5000,
        threaded=True
    )