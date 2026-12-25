const { extractTextFromFile } = require('../services/evalgradoService');
const { generateAdaptedReport } = require('../services/iaClaroService');

// El informe solo se trata en memoria: no se guarda en ningun sitio.
async function calliaClaro(req, res) {
	if (!req.files || Object.keys(req.files).length === 0) {
        return res.status(400).json({ error: 'No file provided.' })
      }
    
      const file = req.files.file
      if (!file || Array.isArray(file)) {
        return res.status(400).json({ error: 'Only one file is allowed.' })
      }
      const allowedMimeTypes = [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain'
      ]
    
      if (!allowedMimeTypes.includes(file.mimetype)) {
        return res.status(400).json({ error: 'Unsupported file type. Only PDF, DOCX and TXT are allowed.' })
      }
    
      try {
        console.log('🔄 Procesando archivo:', `(${file.size} bytes)`)
        
        let extractedText = ''
        try {
          extractedText = await extractTextFromFile(file)
        } catch (extractError) {
          // Sin el error completo: axios incluye en el la clave del servicio.
          console.error('Error al extraer el texto:', extractError.response?.status || extractError.message)
          return res.status(500).json({
            error: 'Error extracting text from document with Form Recognizer'
          })
        }
    
        if (!extractedText || extractedText.trim().length < 10) {
          return res.status(400).json({
            error: 'Could not extract text from document or content is too short'
          })
        }
    
        console.log('📄 Texto extraído:', extractedText.length, 'caracteres')
    
        // Obtener el tipo de informe del body (por defecto ia_estandar)
        const reportType = req.body.reportType || 'ia_estandar'
        console.log('📋 Tipo de informe seleccionado:', reportType)
        
        // Generar informe adaptado usando la función existente
        const result = await generateAdaptedReport(extractedText, reportType)
    
        console.log('✅ Informe adaptado generado exitosamente')
    
        res.status(200).json({
          success: true,
          message: 'Adapted report generated successfully',
          originalText: extractedText,
          anonymizedText: result.anonymizedOriginal,
          adaptedReport: result.adaptedContent,
          tokenCount: result.tokenCount,
          generationTime: result.generationTime
        })
    
      } catch (error) {
        console.error('❌ Error al procesar el informe:', error.message)
        res.status(500).json({ 
          error: 'Internal server error processing the report.'
        })
      }
}

module.exports = {
	calliaClaro
  };